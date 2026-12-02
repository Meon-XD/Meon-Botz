package id.meon.mcbridge;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer;
import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.ConsoleCommandSender;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.plugin.java.JavaPlugin;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

public final class MeonMCBridge extends JavaPlugin implements Listener {

    private static final String EVENT_PATH = "/api/minecraft/event";
    private static final String COMMAND_PATH = "/api/minecraft/commands";
    private static final String RESULT_PATH = "/api/minecraft/command-result";

    private final Map<UUID, Long> joinTimes = new ConcurrentHashMap<>();
    private final AtomicBoolean polling = new AtomicBoolean(false);

    private HttpClient client;
    private Gson gson;
    private ScheduledExecutorService scheduler;

    private String baseUrl = "http://127.0.0.1:3000";
    private String token = "";
    private String secret = "";
    private String serverName = "Minecraft Server";
    private int heartbeatSeconds = 30;
    private int pollSeconds = 2;
    private int httpTimeoutSeconds = 10;
    private boolean sendJoin = true;
    private boolean sendLeave = true;
    private boolean sendPlayerList = true;
    private boolean allowPlayerMessages = true;
    private boolean debugEnabled = false;

    private volatile long lastHeartbeatAt = 0L;
    private volatile long lastPollAt = 0L;
    private volatile long lastFailureLogAt = 0L;

    @Override
    public void onEnable() {
        saveDefaultConfig();
        loadSettings();

        client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(httpTimeoutSeconds))
                .build();
        gson = new Gson();

        scheduler = Executors.newScheduledThreadPool(2, runnable -> {
            Thread thread = new Thread(runnable, "MeonMCBridge");
            thread.setDaemon(true);
            return thread;
        });

        getServer().getPluginManager().registerEvents(this, this);
        for (Player online : Bukkit.getOnlinePlayers()) {
            joinTimes.putIfAbsent(online.getUniqueId(), System.currentTimeMillis());
        }

        scheduler.scheduleAtFixedRate(this::heartbeat, 5, heartbeatSeconds, TimeUnit.SECONDS);
        scheduler.scheduleWithFixedDelay(this::pollCommands, 1, pollSeconds, TimeUnit.SECONDS);

        sendStatus("starting");
        getLogger().info("MeonMCBridge aktif -> " + baseUrl + " (token: " + tokenFingerprint() + ")");
        if (token.isEmpty()) {
            getLogger().warning("Token bridge kosong! Salin MC_BRIDGE_TOKEN dari bot ke token di config.yml, lalu /meonbridge reload.");
        }
    }

    @Override
    public void onDisable() {
        try {
            JsonObject payload = baseEvent("offline");
            payload.addProperty("online", false);
            postBlocking(EVENT_PATH, gson.toJson(payload));
        } catch (Exception ignored) {
            // server mungkin sudah menutup koneksi
        }

        if (scheduler != null) {
            scheduler.shutdownNow();
        }
    }

    private void loadSettings() {
        reloadConfig();
        baseUrl = trimTrailingSlash(getConfig().getString("bot-url", "http://127.0.0.1:3000"));
        if (baseUrl.isEmpty()) {
            baseUrl = "http://127.0.0.1:3000";
        }
        token = getConfig().getString("token", "");
        secret = getConfig().getString("secret", "");
        if (token == null) {
            token = "";
        }
        if (secret == null) {
            secret = "";
        }
        token = token.trim();
        secret = secret.trim();
        serverName = getConfig().getString("server-name", "Minecraft Server");
        if (serverName == null || serverName.isEmpty()) {
            serverName = "Minecraft Server";
        }
        int configuredHeartbeat = getConfig().getInt("heartbeat-seconds", 30);
        heartbeatSeconds = Math.min(60, Math.max(5, configuredHeartbeat));
        if (configuredHeartbeat > 60) {
            getLogger().warning("heartbeat-seconds " + configuredHeartbeat + " terlalu lama; dipakai 60 detik agar bot tidak menandai plugin offline.");
        }
        pollSeconds = Math.max(1, getConfig().getInt("poll-seconds", 2));
        httpTimeoutSeconds = Math.max(3, getConfig().getInt("http-timeout-seconds", 10));
        sendJoin = getConfig().getBoolean("send-join", true);
        sendLeave = getConfig().getBoolean("send-leave", true);
        sendPlayerList = getConfig().getBoolean("send-player-list", true);
        allowPlayerMessages = getConfig().getBoolean("allow-player-messages", true);
        debugEnabled = getConfig().getBoolean("debug", false);
    }

    private String trimTrailingSlash(String value) {
        String url = value == null ? "" : value.trim();
        while (url.endsWith("/")) {
            url = url.substring(0, url.length() - 1);
        }
        return url;
    }

    private String tokenFingerprint() {
        if (token == null || token.isEmpty()) {
            return "KOSONG";
        }
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8));
            StringBuilder builder = new StringBuilder(12);
            for (int i = 0; i < 6; i++) {
                builder.append(String.format("%02x", hash[i]));
            }
            return builder.toString();
        } catch (Exception error) {
            return "?";
        }
    }

    private void logFailure(String path, String reason) {
        long now = System.currentTimeMillis();
        if (now - lastFailureLogAt < 60000L) {
            debug("Gagal " + path + ": " + reason);
            return;
        }
        lastFailureLogAt = now;
        if (reason != null && (reason.contains("401") || reason.contains("403"))) {
            getLogger().warning("Bridge menolak " + path + " (" + reason + "). Token plugin tidak cocok dengan bot. "
                    + "Fingerprint plugin: " + tokenFingerprint() + ". Samakan token di config.yml dengan MC_BRIDGE_TOKEN bot.");
        } else {
            getLogger().warning("Gagal menghubungi bridge " + path + ": " + reason
                    + ". Cek bot-url, port, firewall, dan apakah bot hidup.");
        }
    }

    private HttpRequest.Builder request(String path) {
        return HttpRequest.newBuilder(URI.create(baseUrl + path))
                .timeout(Duration.ofSeconds(httpTimeoutSeconds))
                .header("Content-Type", "application/json")
                .header("Accept", "application/json")
                .header("Authorization", "Bearer " + token)
                .header("User-Agent", "MeonMCBridge/2.2");
    }

    private HttpRequest.Builder signed(HttpRequest.Builder builder, String body) {
        if (secret != null && !secret.isEmpty()) {
            String timestamp = String.valueOf(System.currentTimeMillis() / 1000);
            builder.header("X-MC-Timestamp", timestamp);
            builder.header("X-MC-Signature", hmac(timestamp + "." + body));
        }
        return builder;
    }

    private String hmac(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] bytes = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder builder = new StringBuilder(bytes.length * 2);
            for (byte value : bytes) {
                builder.append(String.format("%02x", value));
            }
            return builder.toString();
        } catch (Exception error) {
            debug("HMAC gagal: " + error.getMessage());
            return "";
        }
    }

    private void sendEventAsync(JsonObject payload) {
        String body = gson.toJson(payload);
        postAsync(EVENT_PATH, body, 0);
    }

    private void postAsync(String path, String body, int attempt) {
        try {
            HttpRequest request = signed(request(path), body)
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();

            client.sendAsync(request, HttpResponse.BodyHandlers.ofString())
                    .whenComplete((response, error) -> {
                        if (error == null && response != null && response.statusCode() / 100 == 2) {
                            return;
                        }
                        String reason = error != null
                                ? error.getMessage()
                                : (response != null ? "HTTP " + response.statusCode() : "tanpa respons");

                        if (attempt < 1 && scheduler != null && !scheduler.isShutdown()) {
                            try {
                                scheduler.schedule(
                                        () -> postAsync(path, body, attempt + 1),
                                        2,
                                        TimeUnit.SECONDS
                                );
                                return;
                            } catch (Exception ignored) {
                                // scheduler sudah berhenti
                            }
                        }
                        logFailure(path, reason);
                    });
        } catch (Exception error) {
            logFailure(path, error.getMessage());
        }
    }

    private boolean postBlocking(String path, String body) {
        try {
            HttpRequest request = signed(request(path), body)
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() / 100 != 2) {
                logFailure(path, "HTTP " + response.statusCode());
                return false;
            }
            return true;
        } catch (Exception error) {
            logFailure(path, error.getMessage());
            return false;
        }
    }

    private void heartbeat() {
        try {
            if (sendStatusBlocking("online")) {
                lastHeartbeatAt = System.currentTimeMillis();
            }
        } catch (Exception error) {
            logFailure(EVENT_PATH, error.getMessage());
        }
    }

    private JsonObject buildStatusPayload(String status) {
        JsonObject payload;
        if ("online".equals(status)) {
            payload = baseEvent("status");
            payload.addProperty("online", true);
            payload.addProperty("status", "online");
        } else {
            payload = baseEvent(status);
        }
        payload.addProperty("players", Bukkit.getOnlinePlayers().size());
        payload.addProperty("maxPlayers", Bukkit.getMaxPlayers());
        payload.addProperty("version", minecraftVersion());
        payload.addProperty("motd", Bukkit.getMotd());
        if (sendPlayerList) {
            payload.add("playerList", playerList());
        }
        return payload;
    }

    private void sendStatus(String status) {
        sendEventAsync(buildStatusPayload(status));
    }

    private boolean sendStatusBlocking(String status) {
        return postBlocking(EVENT_PATH, gson.toJson(buildStatusPayload(status)));
    }

    private JsonArray playerList() {
        return playerList(null);
    }

    private JsonArray playerList(Player exclude) {
        JsonArray list = new JsonArray();
        for (Player player : Bukkit.getOnlinePlayers()) {
            if (exclude != null && player.getUniqueId().equals(exclude.getUniqueId())) {
                continue;
            }
            Location location = player.getLocation();
            JsonObject entry = new JsonObject();
            entry.addProperty("name", player.getName());
            entry.addProperty("uuid", player.getUniqueId().toString());
            entry.addProperty("world", player.getWorld().getName());
            entry.addProperty("x", Math.round(location.getX() * 10.0) / 10.0);
            entry.addProperty("y", Math.round(location.getY() * 10.0) / 10.0);
            entry.addProperty("z", Math.round(location.getZ() * 10.0) / 10.0);
            entry.addProperty("ping", player.getPing());
            entry.addProperty("health", Math.round(player.getHealth() * 10.0) / 10.0);
            entry.addProperty("gameMode", player.getGameMode().name());
            list.add(entry);
        }
        return list;
    }

    private void pollCommands() {
        if (!polling.compareAndSet(false, true)) {
            return;
        }
        try {
            HttpRequest request = request(COMMAND_PATH).GET().build();
            HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
            lastPollAt = System.currentTimeMillis();

            if (response.statusCode() != 200) {
                logFailure(COMMAND_PATH, "HTTP " + response.statusCode());
                return;
            }

            JsonObject root = JsonParser.parseString(response.body()).getAsJsonObject();
            if (!root.has("command") || root.get("command").isJsonNull()) {
                return;
            }

            JsonObject command = root.getAsJsonObject("command");
            if (!command.has("id") || !command.has("command")) {
                return;
            }

            String id = command.get("id").getAsString();
            String text = command.get("command").getAsString();
            Bukkit.getScheduler().runTask(this, () -> executeCommand(id, text));
        } catch (Exception error) {
            logFailure(COMMAND_PATH, error.getMessage());
        } finally {
            polling.set(false);
        }
    }

    private void executeCommand(String id, String commandText) {
        List<String> output = new ArrayList<>();
        boolean success;
        try {
            CommandSender recorder = createRecorder(output);
            success = Bukkit.dispatchCommand(recorder, commandText);
        } catch (Throwable error) {
            success = false;
            output.add("Error: " + error.getMessage());
        }

        String text = String.join("\n", output);
        if (text.length() > 7000) {
            text = text.substring(text.length() - 7000);
        }

        JsonObject payload = new JsonObject();
        payload.addProperty("id", id);
        payload.addProperty("success", success);
        payload.addProperty("output", text);
        postAsync(RESULT_PATH, gson.toJson(payload), 0);
    }

    private void recordOutput(List<String> output, Object arg) {
        if (arg == null) {
            return;
        }
        if (arg instanceof String) {
            output.add((String) arg);
            return;
        }
        if (arg instanceof String[]) {
            Collections.addAll(output, (String[]) arg);
            return;
        }
        if (arg instanceof Component) {
            try {
                output.add(PlainTextComponentSerializer.plainText().serialize((Component) arg));
            } catch (Throwable ignored) {
                output.add(arg.toString());
            }
            return;
        }
        if (arg instanceof Iterable<?>) {
            for (Object item : (Iterable<?>) arg) {
                recordOutput(output, item);
            }
            return;
        }
        if (arg.getClass().isArray()) {
            int length = java.lang.reflect.Array.getLength(arg);
            for (int i = 0; i < length; i++) {
                recordOutput(output, java.lang.reflect.Array.get(arg, i));
            }
            return;
        }
        try {
            Class<?> componentClass = Class.forName("net.kyori.adventure.text.Component");
            if (componentClass.isInstance(arg)) {
                Method plainText = Class.forName("net.kyori.adventure.text.serializer.plain.PlainTextComponentSerializer")
                        .getMethod("plainText");
                Object serializer = plainText.invoke(null);
                Method serialize = serializer.getClass().getMethod("serialize", componentClass);
                Object text = serialize.invoke(serializer, arg);
                if (text != null) {
                    output.add(String.valueOf(text));
                    return;
                }
            }
        } catch (Throwable ignored) {
            // fallback ke toString
        }
        output.add(String.valueOf(arg));
    }

    @SuppressWarnings("deprecation")
    private CommandSender createRecorder(List<String> output) {
        return (CommandSender) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{CommandSender.class, ConsoleCommandSender.class},
                (proxy, method, args) -> {
                    String name = method.getName();
                    if ("sendMessage".equals(name)) {
                        if (args != null) {
                            for (Object arg : args) {
                                recordOutput(output, arg);
                            }
                        }
                        return null;
                    }
                    if ("sendPlainMessage".equals(name) || "sendRichMessage".equals(name)) {
                        if (args != null && args.length > 0) {
                            recordOutput(output, args[0]);
                        }
                        return null;
                    }
                    if ("getServer".equals(name)) {
                        return Bukkit.getServer();
                    }
                    if ("getName".equals(name) || "getDisplayName".equals(name)) {
                        return "MeonBridge";
                    }
                    if ("isOp".equals(name) || "hasPermission".equals(name) || "isPermissionSet".equals(name)) {
                        return true;
                    }
                    if ("getEffectivePermissions".equals(name)) {
                        return Collections.emptySet();
                    }
                    if ("spigot".equals(name)) {
                        return Bukkit.getConsoleSender().spigot();
                    }
                    if ("name".equals(name)) {
                        return Component.text("MeonBridge");
                    }
                    if ("toString".equals(name)) {
                        return "MeonBridge";
                    }
                    if ("hashCode".equals(name)) {
                        return System.identityHashCode(proxy);
                    }
                    if ("equals".equals(name)) {
                        return proxy == args[0];
                    }

                    Class<?> type = method.getReturnType();
                    if (type == boolean.class) {
                        return false;
                    }
                    if (type == int.class) {
                        return 0;
                    }
                    if (type == long.class) {
                        return 0L;
                    }
                    return null;
                }
        );
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onPlayerJoin(PlayerJoinEvent event) {
        Player player = event.getPlayer();
        joinTimes.put(player.getUniqueId(), System.currentTimeMillis());
        if (!sendJoin) {
            return;
        }

        JsonObject payload = baseEvent("join");
        payload.addProperty("id", UUID.randomUUID().toString());
        payload.addProperty("player", player.getName());
        payload.addProperty("uuid", player.getUniqueId().toString());
        payload.addProperty("platform", "java");
        payload.addProperty("device", "Java Edition");
        payload.addProperty("version", minecraftVersion());
        payload.addProperty("world", player.getWorld().getName());

        Location location = player.getLocation();
        payload.addProperty("x", location.getX());
        payload.addProperty("y", location.getY());
        payload.addProperty("z", location.getZ());
        payload.addProperty("ping", player.getPing());
        payload.addProperty("players", joinTimes.size());
        payload.addProperty("maxPlayers", Bukkit.getMaxPlayers());
        if (sendPlayerList) {
            payload.add("playerList", playerList());
        }

        sendEventAsync(payload);
    }

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onPlayerQuit(PlayerQuitEvent event) {
        Player player = event.getPlayer();
        Long joinedAt = joinTimes.remove(player.getUniqueId());
        long seconds = joinedAt == null ? 0 : Math.max(0, (System.currentTimeMillis() - joinedAt) / 1000);
        if (!sendLeave) {
            return;
        }

        JsonObject payload = baseEvent("leave");
        payload.addProperty("id", UUID.randomUUID().toString());
        payload.addProperty("player", player.getName());
        payload.addProperty("uuid", player.getUniqueId().toString());
        payload.addProperty("platform", "java");
        payload.addProperty("device", "Java Edition");
        payload.addProperty("version", minecraftVersion());
        payload.addProperty("world", player.getWorld().getName());
        payload.addProperty("sessionSeconds", seconds);
        payload.addProperty("players", joinTimes.size());
        payload.addProperty("maxPlayers", Bukkit.getMaxPlayers());
        if (sendPlayerList) {
            payload.add("playerList", playerList(player));
        }

        sendEventAsync(payload);
    }

    private JsonObject baseEvent(String event) {
        JsonObject payload = new JsonObject();
        payload.addProperty("event", event);
        payload.addProperty("server", serverName);
        return payload;
    }

    private String minecraftVersion() {
        String version = Bukkit.getBukkitVersion();
        int dash = version.indexOf('-');
        return dash > 0 ? version.substring(0, dash) : version;
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if ("wa".equalsIgnoreCase(command.getName())) {
            return handlePlayerMessage(sender, args);
        }
        String sub = args.length == 0 ? "status" : args[0].toLowerCase();

        if ("reload".equals(sub)) {
            loadSettings();
            sender.sendMessage("[MeonBridge] Config di-reload. Token: " + tokenFingerprint());
            if (token.isEmpty()) {
                sender.sendMessage("[MeonBridge] PERINGATAN: token kosong. Salin MC_BRIDGE_TOKEN dari bot.");
            }
            return true;
        }

        if ("token".equals(sub)) {
            if (args.length < 2 || args[1].trim().isEmpty()) {
                sender.sendMessage("[MeonBridge] Usage: /meonbridge token <token>");
                sender.sendMessage("[MeonBridge] Token saat ini: " + tokenFingerprint());
                return true;
            }
            getConfig().set("token", args[1].trim());
            saveConfig();
            loadSettings();
            sender.sendMessage("[MeonBridge] Token disimpan (fingerprint " + tokenFingerprint() + "). Mengirim heartbeat...");
            sendStatus("online");
            return true;
        }

        if ("url".equals(sub)) {
            if (args.length < 2 || args[1].trim().isEmpty()) {
                sender.sendMessage("[MeonBridge] Usage: /meonbridge url <http://host:port>");
                sender.sendMessage("[MeonBridge] URL saat ini: " + baseUrl);
                return true;
            }
            String value = args[1].trim();
            if (!value.startsWith("http://") && !value.startsWith("https://")) {
                sender.sendMessage("[MeonBridge] URL harus diawali http:// atau https://");
                return true;
            }
            getConfig().set("bot-url", value);
            saveConfig();
            loadSettings();
            sender.sendMessage("[MeonBridge] bot-url disimpan: " + baseUrl);
            sendStatus("online");
            return true;
        }

        if ("ping".equals(sub)) {
            JsonObject payload = buildStatusPayload("online");
            String body = gson.toJson(payload);
            sender.sendMessage("[MeonBridge] Ping ke " + baseUrl + " ...");
            Bukkit.getScheduler().runTaskAsynchronously(this, () -> {
                boolean ok = postBlocking(EVENT_PATH, body);
                Bukkit.getScheduler().runTask(this, () ->
                        sender.sendMessage("[MeonBridge] Ping " + (ok ? "OK" : "GAGAL") + " (detail di console)."));
            });
            return true;
        }

        if ("test".equals(sub)) {
            JsonObject payload = baseEvent("join");
            payload.addProperty("id", UUID.randomUUID().toString());
            payload.addProperty("player", "MeonTest");
            payload.addProperty("uuid", UUID.randomUUID().toString());
            payload.addProperty("platform", "java");
            payload.addProperty("device", "Java Edition");
            payload.addProperty("version", minecraftVersion());
            payload.addProperty("world", "world");
            sendEventAsync(payload);
            sender.sendMessage("[MeonBridge] Test join dikirim ke bot.");
            return true;
        }

        sender.sendMessage("[MeonBridge] Status");
        sender.sendMessage("  URL      : " + baseUrl);
        sender.sendMessage("  Token    : " + (token == null || token.isEmpty() ? "BELUM DISET" : "terpasang (" + tokenFingerprint() + ")"));
        sender.sendMessage("  HMAC     : " + (secret == null || secret.isEmpty() ? "nonaktif" : "aktif"));
        sender.sendMessage("  Server   : " + serverName);
        sender.sendMessage("  Heartbeat: " + (lastHeartbeatAt == 0 ? "-" : (System.currentTimeMillis() - lastHeartbeatAt) + " ms lalu"));
        sender.sendMessage("  Poll     : " + (lastPollAt == 0 ? "-" : (System.currentTimeMillis() - lastPollAt) + " ms lalu"));
        sender.sendMessage("  Players  : " + Bukkit.getOnlinePlayers().size() + "/" + Bukkit.getMaxPlayers());
        if (token.isEmpty()) {
            sender.sendMessage("  PERINGATAN: token kosong. Salin MC_BRIDGE_TOKEN dari bot.");
        }
        return true;
    }

    private boolean handlePlayerMessage(CommandSender sender, String[] args) {
        if (!(sender instanceof Player player)) {
            sender.sendMessage("[MeonBridge] Command /wa hanya bisa dipakai player.");
            return true;
        }
        if (!allowPlayerMessages) {
            player.sendMessage("§c[MeonBridge] Fitur pesan ke WhatsApp sedang dimatikan.");
            return true;
        }
        String message = String.join(" ", args).trim();
        if (message.isEmpty()) {
            player.sendMessage("§e[MeonBridge] Usage: /wa <pesan>");
            return true;
        }
        if (message.length() > 500) {
            message = message.substring(0, 500);
        }

        JsonObject payload = baseEvent("player_message");
        payload.addProperty("id", UUID.randomUUID().toString());
        payload.addProperty("player", player.getName());
        payload.addProperty("uuid", player.getUniqueId().toString());
        payload.addProperty("message", message);
        payload.addProperty("platform", "java");
        payload.addProperty("device", "Java Edition");
        payload.addProperty("version", minecraftVersion());
        payload.addProperty("world", player.getWorld().getName());

        Location location = player.getLocation();
        payload.addProperty("x", location.getX());
        payload.addProperty("y", location.getY());
        payload.addProperty("z", location.getZ());
        payload.addProperty("players", joinTimes.size());
        payload.addProperty("maxPlayers", Bukkit.getMaxPlayers());
        if (sendPlayerList) {
            payload.add("playerList", playerList());
        }

        sendEventAsync(payload);
        player.sendMessage("§a[MeonBridge] Pesan terkirim ke WhatsApp.");
        return true;
    }

    private void debug(String message) {
        if (debugEnabled) {
            getLogger().info("[debug] " + message);
        }
    }
}
