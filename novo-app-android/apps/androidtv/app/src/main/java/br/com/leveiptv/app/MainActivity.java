package br.com.leveiptv.app;

import android.app.Activity;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.media.MediaCodecInfo;
import android.media.MediaCodecList;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Log;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.Format;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.TrackGroup;
import androidx.media3.common.TrackSelectionOverride;
import androidx.media3.common.TrackSelectionParameters;
import androidx.media3.common.Tracks;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.hls.HlsMediaSource;
import androidx.media3.exoplayer.source.BehindLiveWindowException;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.exoplayer.source.MediaSource;
import androidx.media3.ui.PlayerView;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.cert.X509Certificate;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Casca Android (celular, tablet, TVBOX e Smart TV Android): carrega o build web local (app/src/main/assets/www)
 * pela origem https do WebViewAssetLoader, para que módulos ES, fetch,
 * IndexedDB e CacheStorage funcionem.
 * O vídeo usa o player nativo Media3/ExoPlayer (atrás da WebView), que
 * reproduz MPEG-TS, HLS e MP4 sem o custo do hls.js dentro do WebView.
 * D-pad, OK, Voltar, mídia e canal são enviados ao app web como eventos.
 */
public class MainActivity extends Activity {
    private static final String TAG = "LeveIPTV";
    private static final String APP_HOST = "appassets.androidplatform.net";
    private static final String APP_URL = "https://" + APP_HOST + "/assets/www/index.html";
    /**
     * Atraso em relação à borda ao vivo nos streams HLS (ms). O Media3 usa por
     * padrão 3x o target duration da playlist; o provedor declara target 5-8 s
     * com segmentos de 2-6 s e janela de apenas 12-36 s, então o padrão caía
     * para trás da janela (BehindLiveWindowException) em poucos segundos.
     */
    private static final long LIVE_TARGET_OFFSET_MS = 4000;
    /** Reinícios automáticos por atraso no ao vivo antes de avisar o app web. */
    private static final int MAX_LIVE_RESTARTS = 5;
    private static final long LIVE_RESTART_WINDOW_MS = 60_000;
    private static final String PAUSE_MEDIA_JS =
            "window.dispatchEvent(new Event('leveiptv:background'));"
                    + "(function(){var v=document.querySelectorAll('video');"
                    + "for(var i=0;i<v.length;i++){try{v[i].pause();}catch(e){}}})();";
    private static final String FOREGROUND_JS =
            "window.dispatchEvent(new Event('leveiptv:foreground'));";

    private WebView webView;
    private WebViewAssetLoader assetLoader;
    private PlayerView playerView;
    private ExoPlayer player;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private float nativeVolume = 1f;
    private String nativeUrl = null;
    private int liveRestarts = 0;
    private long liveRestartWindowStartMs = 0;
    private volatile boolean nativeLive = false;
    private volatile boolean nativePaused = true;
    private volatile boolean nativeBuffering = false;
    private volatile long nativePositionMs = 0;
    private volatile long nativeDurationMs = 0;
    // A ponte JS é chamada fora da thread da UI: as faixas são lidas pelo ticker
    // (thread principal) e guardadas aqui como JSON pronto.
    private volatile String nativeCapabilitiesJson = "{\"audio\":[],\"subtitles\":[],\"qualities\":[]}";

    private final Runnable ticker = new Runnable() {
        @Override
        public void run() {
            updateFromPlayer();
            mainHandler.postDelayed(this, 300);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // App de TV: mantém a tela ligada enquanto a Activity está em primeiro plano.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        // Inspeção por Chrome DevTools só nos builds de depuração (testes automatizados).
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        setContentView(R.layout.activity_main);
        playerView = (PlayerView) findViewById(R.id.native_player);
        playerView.setUseController(false);
        webView = (WebView) findViewById(R.id.webview);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        // A página é servida em https://appassets...; as listas do usuário podem
        // usar streams HTTP, então o WebView precisa permitir conteúdo misto.
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        // Toque em celular/tablet: sem zoom por duplo toque; a interface é de tela cheia.
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        // Transparente para o vídeo nativo aparecer atrás do player web.
        webView.setBackgroundColor(Color.TRANSPARENT);
        webView.setFocusable(true);
        webView.setFocusableInTouchMode(true);
        webView.addJavascriptInterface(new NativeBridge(), "LeveIPTVNative");
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String scheme = request.getUrl().getScheme();
                String host = request.getUrl().getHost();
                if (host != null && host.equalsIgnoreCase(APP_HOST)) {
                    return assetLoader.shouldInterceptRequest(request.getUrl());
                }
                // O provedor não envia Access-Control-Allow-Origin e o WebView
                // aplica CORS na origem https://appassets...; sem isto o fetch
                // da lista falha como "sem resposta de rede". As chamadas
                // externas são feitas aqui e devolvem CORS liberado.
                if (("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme))
                        && "GET".equalsIgnoreCase(request.getMethod())) {
                    Log.i(TAG, "proxy GET " + request.getUrl());
                    WebResourceResponse proxied = proxyRequest(request);
                    if (proxied != null) return proxied;
                    Log.w(TAG, "proxy sem resposta; tentando direto: " + request.getUrl());
                }
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isLocalUrl(request.getUrl().toString());
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return !isLocalUrl(url);
            }
        });
        webView.loadUrl(APP_URL);
        webView.requestFocus();
        hideSystemUi();
    }

    /** InputStream que fecha a conexão HTTP quando o WebView termina de ler. */
    private static final class ClosingInputStream extends FilterInputStream {
        private final HttpURLConnection connection;
        private final String url;
        private long total = 0;
        private boolean loggedEof = false;

        ClosingInputStream(InputStream in, HttpURLConnection connection, String url) {
            super(in);
            this.connection = connection;
            this.url = url;
        }

        @Override
        public int read() throws IOException {
            int value = super.read();
            if (value < 0) logEof(); else total += 1;
            return value;
        }

        @Override
        public int read(byte[] buffer, int offset, int count) throws IOException {
            int read = super.read(buffer, offset, count);
            if (read < 0) logEof(); else total += read;
            return read;
        }

        private void logEof() {
            if (loggedEof) return;
            loggedEof = true;
            Log.i(TAG, "proxy EOF " + total + " bytes " + url);
        }

        @Override
        public void close() throws IOException {
            Log.i(TAG, "proxy close " + total + " bytes " + url);
            try {
                super.close();
            } finally {
                connection.disconnect();
            }
        }
    }

    /**
     * Busca um recurso externo (GET) no nativo e devolve a resposta ao WebView
     * com os cabeçalhos de CORS. Segue redirecionamentos, inclusive entre
     * http e https. Em falha de rede devolve null para o WebView tentar direto.
     */
    /**
     * Certificados de CDNs de pôsteres/API em Android antigo podem não estar
     * na lista de CAs do aparelho (ex.: image.tmdb.org). O proxy aceita o TLS
     * para essas imagens e chamadas da API, como o app já faz com HTTP claro.
     */
    private static SSLSocketFactory trustAllSocketFactory() {
        try {
            TrustManager[] managers = new TrustManager[] {
                new X509TrustManager() {
                    @Override
                    public void checkClientTrusted(X509Certificate[] chain, String authType) {}

                    @Override
                    public void checkServerTrusted(X509Certificate[] chain, String authType) {}

                    @Override
                    public X509Certificate[] getAcceptedIssuers() {
                        return new X509Certificate[0];
                    }
                }
            };
            SSLContext context = SSLContext.getInstance("TLS");
            context.init(null, managers, null);
            return context.getSocketFactory();
        } catch (Exception ignored) {
            return null;
        }
    }

    private WebResourceResponse proxyRequest(WebResourceRequest request) {
        Map<String, String> requestHeaders = request.getRequestHeaders();
        try {
            String current = request.getUrl().toString();
            HttpURLConnection connection = null;
            for (int hop = 0; hop < 5; hop += 1) {
                URL url = new URL(current);
                HttpURLConnection candidate = (HttpURLConnection) url.openConnection();
                candidate.setInstanceFollowRedirects(false);
                candidate.setConnectTimeout(15_000);
                candidate.setReadTimeout(60_000);
                candidate.setRequestMethod("GET");
                candidate.setRequestProperty("Accept-Encoding", "identity");
                if (candidate instanceof HttpsURLConnection) {
                    HttpsURLConnection https = (HttpsURLConnection) candidate;
                    SSLSocketFactory factory = trustAllSocketFactory();
                    if (factory != null) https.setSSLSocketFactory(factory);
                    https.setHostnameVerifier((hostname, session) -> true);
                }
                if (requestHeaders != null) {
                    for (Map.Entry<String, String> entry : requestHeaders.entrySet()) {
                        String name = entry.getKey();
                        if (name == null || entry.getValue() == null) continue;
                        if (name.equalsIgnoreCase("Accept-Encoding")
                                || name.equalsIgnoreCase("Host")
                                || name.equalsIgnoreCase("Origin")
                                || name.equalsIgnoreCase("Referer")
                                || name.equalsIgnoreCase("Connection")) {
                            continue;
                        }
                        candidate.setRequestProperty(name, entry.getValue());
                    }
                }
                int status = candidate.getResponseCode();
                if (status >= 300 && status < 400) {
                    String location = candidate.getHeaderField("Location");
                    if (location != null) {
                        URL next = new URL(url, location);
                        String protocol = next.getProtocol();
                        candidate.disconnect();
                        current = next.toString();
                        if (!"http".equalsIgnoreCase(protocol) && !"https".equalsIgnoreCase(protocol)) {
                            return null;
                        }
                        continue;
                    }
                }
                connection = candidate;
                break;
            }
            if (connection == null) return null;

            int status = connection.getResponseCode();
            String reason = connection.getResponseMessage();
            InputStream body = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
            if (body == null) body = new ByteArrayInputStream(new byte[0]);

            String mime = "application/octet-stream";
            String charset = null;
            String contentType = connection.getContentType();
            if (contentType != null && !contentType.trim().isEmpty()) {
                String[] parts = contentType.split(";");
                if (parts[0].trim().length() > 0) mime = parts[0].trim();
                for (int i = 1; i < parts.length; i += 1) {
                    String part = parts[i].trim();
                    if (part.toLowerCase(Locale.ROOT).startsWith("charset=")) {
                        charset = part.substring("charset=".length()).trim().replace("\"", "");
                    }
                }
            }

            Log.i(TAG, "proxy resposta " + status + " (" + mime + ") " + connection.getURL());
            Map<String, String> responseHeaders = new HashMap<>();
            responseHeaders.put("Access-Control-Allow-Origin", "*");
            responseHeaders.put("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
            responseHeaders.put("Access-Control-Allow-Headers", "*");
            responseHeaders.put("Cache-Control", "no-store");
            return new WebResourceResponse(
                    mime,
                    charset,
                    status,
                    reason == null || reason.isEmpty() ? "OK" : reason,
                    responseHeaders,
                    new ClosingInputStream(body, connection, connection.getURL().toString()));
        } catch (Exception error) {
            Log.w(TAG, "Falha ao buscar recurso externo: " + error.getMessage());
            return null;
        }
    }

    private static boolean isLocalUrl(String url) {
        if (url == null) return false;
        String lower = url.toLowerCase(Locale.ROOT);
        return lower.startsWith("https://" + APP_HOST + "/")
                || lower.startsWith("about:")
                || lower.startsWith("blob:")
                || lower.startsWith("data:");
    }

    private void hideSystemUi() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    private void pauseMedia() {
        // Sempre pausa: antes, um player nativo em preparação (isPlaying=false)
        // continuava tocando ao sair do app.
        if (player != null) {
            player.pause();
            nativePaused = true;
        }
        if (webView != null) webView.evaluateJavascript(PAUSE_MEDIA_JS, null);
    }

    private void dispatchKey(String key) {
        if (webView == null || key == null) return;
        webView.evaluateJavascript(
                "window.dispatchEvent(new KeyboardEvent('keydown',{key:'" + key + "',bubbles:true}));",
                null);
    }

    /* ---------- Player nativo (Media3/ExoPlayer) ---------- */

    private void ensurePlayer() {
        if (player != null) return;
        player = new ExoPlayer.Builder(this)
                .setAudioAttributes(AudioAttributes.DEFAULT, true)
                .build();
        player.setVolume(nativeVolume);
        player.addListener(new Player.Listener() {
            @Override
            public void onPlaybackStateChanged(int playbackState) {
                updateFromPlayer();
                if (playbackState == Player.STATE_ENDED) emitNativeEvent("ended", null, 0);
            }

            @Override
            public void onIsPlayingChanged(boolean isPlaying) {
                updateFromPlayer();
            }

            @Override
            public void onPlayerError(PlaybackException error) {
                updateFromPlayer();
                Log.w(TAG, "Erro de reprodução (código " + error.errorCode + ")", error);
                if (isBehindLiveWindow(error) && restartLiveIfNeeded()) return;
                emitNativeEvent("error", describeError(error), error.errorCode);
            }
        });
        playerView.setPlayer(player);
    }

    private void openNative(String url, boolean live, double startAtSeconds) {
        if (url == null || url.isEmpty()) return;
        ensurePlayer();
        nativeUrl = url;
        nativeLive = live;
        liveRestarts = 0;
        liveRestartWindowStartMs = 0;
        nativePaused = false;
        nativeBuffering = true;
        nativePositionMs = 0;
        nativeDurationMs = 0;
        nativeCapabilitiesJson = "{\"audio\":[],\"subtitles\":[],\"qualities\":[]}";

        player.setMediaSource(buildMediaSource(url, live), true);
        player.setPlayWhenReady(true);
        player.prepare();
        if (!live && startAtSeconds > 1) {
            player.seekTo((long) (startAtSeconds * 1000));
        }
        playerView.setVisibility(View.VISIBLE);
        mainHandler.removeCallbacks(ticker);
        mainHandler.post(ticker);
    }

    private void closeNative() {
        mainHandler.removeCallbacks(ticker);
        if (player != null) {
            player.stop();
            playerView.setPlayer(null);
            player.release();
            player = null;
        }
        nativeUrl = null;
        nativeLive = false;
        nativePaused = true;
        nativeBuffering = false;
        nativePositionMs = 0;
        nativeDurationMs = 0;
        nativeCapabilitiesJson = "{\"audio\":[],\"subtitles\":[],\"qualities\":[]}";
        playerView.setVisibility(View.GONE);
    }

    private static boolean isHlsUrl(String url) {
        return url != null && url.toLowerCase(Locale.ROOT).contains(".m3u8");
    }

    /**
     * HLS ao vivo com atraso curto e redirecionamentos permitidos; VOD e
     * MPEG-TS continuam no player padrão (progressive).
     */
    private MediaSource buildMediaSource(String url, boolean live) {
        MediaItem.Builder itemBuilder = new MediaItem.Builder().setUri(url);
        if (isHlsUrl(url)) {
            if (live) {
                itemBuilder.setLiveConfiguration(new MediaItem.LiveConfiguration.Builder()
                        .setTargetOffsetMs(LIVE_TARGET_OFFSET_MS)
                        .build());
            }
            DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
                    .setAllowCrossProtocolRedirects(true)
                    .setConnectTimeoutMs(15_000)
                    .setReadTimeoutMs(15_000);
            return new HlsMediaSource.Factory(http).createMediaSource(itemBuilder.build());
        }
        return new DefaultMediaSourceFactory(this).createMediaSource(itemBuilder.build());
    }

    private static boolean isBehindLiveWindow(PlaybackException error) {
        if (error.errorCode == PlaybackException.ERROR_CODE_BEHIND_LIVE_WINDOW) return true;
        return error.getCause() instanceof BehindLiveWindowException;
    }

    /**
     * Ao ficar atrás da janela ao vivo o ExoPlayer não se recupera sozinho:
     * recria a fonte com o atraso curto e volta pela borda ao vivo, com limite
     * de tentativas para não entrar em laço.
     */
    private boolean restartLiveIfNeeded() {
        if (player == null || nativeUrl == null || !nativeLive) return false;
        long now = SystemClock.elapsedRealtime();
        if (liveRestartWindowStartMs == 0 || now - liveRestartWindowStartMs > LIVE_RESTART_WINDOW_MS) {
            liveRestartWindowStartMs = now;
            liveRestarts = 0;
        }
        if (liveRestarts >= MAX_LIVE_RESTARTS) return false;
        liveRestarts += 1;
        Log.w(TAG, "Ao vivo atrás da janela; reiniciando na borda (" + liveRestarts + "/" + MAX_LIVE_RESTARTS + ")");
        player.setMediaSource(buildMediaSource(nativeUrl, true), true);
        player.setPlayWhenReady(true);
        player.prepare();
        return true;
    }

    private void updateFromPlayer() {
        if (player == null) return;
        nativePositionMs = Math.max(0, player.getCurrentPosition());
        long duration = player.getDuration();
        if (duration > 0) nativeDurationMs = duration;
        int state = player.getPlaybackState();
        nativeBuffering = state == Player.STATE_BUFFERING;
        nativePaused = !player.getPlayWhenReady()
                || state == Player.STATE_IDLE
                || state == Player.STATE_ENDED;
        try {
            nativeCapabilitiesJson = buildCapabilitiesJson();
        } catch (RuntimeException ignored) {
            // player liberado no meio do tick: mantém o último JSON
        }
    }

    private static String describeError(PlaybackException error) {
        int code = error.errorCode;
        if (code == PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED
                || code == PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT
                || code == PlaybackException.ERROR_CODE_IO_BAD_HTTP_STATUS) {
            return "O canal não respondeu. Ele pode estar fora do ar.";
        }
        if (isDecoderError(code)) {
            return "Este vídeo não é compatível com este aparelho.";
        }
        return "Falha na reprodução do stream. Tentando reconectar…";
    }

    private static boolean isDecoderError(int code) {
        return code >= PlaybackException.ERROR_CODE_DECODER_INIT_FAILED
                && code <= PlaybackException.ERROR_CODE_DECODING_RESOURCES_RECLAIMED;
    }

    private void emitNativeEvent(String type, String message, int code) {
        if (webView == null) return;
        JSONObject detail = new JSONObject();
        try {
            detail.put("type", type);
            if (message != null) detail.put("message", message);
            if (code != 0) detail.put("code", code);
        } catch (JSONException ignored) {
            return;
        }
        webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('leveiptv:native-player',{detail:" + detail + "}));",
                null);
    }

    private String buildStateJson() {
        JSONObject state = new JSONObject();
        try {
            state.put("currentTime", nativePositionMs / 1000.0);
            state.put("duration", nativeLive ? 0 : nativeDurationMs / 1000.0);
            state.put("paused", nativePaused);
            state.put("buffering", nativeBuffering);
            state.put("live", nativeLive);
        } catch (JSONException ignored) {
            // JSONObject com valores primitivos não falha; mantém o objeto vazio.
        }
        return state.toString();
    }

    /* ---------- Faixas de áudio e legenda ---------- */

    private static final class TrackRef {
        final Tracks.Group owner;
        final TrackGroup group;
        final int index;

        TrackRef(Tracks.Group owner, TrackGroup group, int index) {
            this.owner = owner;
            this.group = group;
            this.index = index;
        }
    }

    /** Índice estável por tipo (áudio/legenda) na ordem das faixas suportadas. */
    private List<TrackRef> collectTracks(int type) {
        List<TrackRef> result = new ArrayList<>();
        if (player == null) return result;
        Tracks tracks = player.getCurrentTracks();
        for (Tracks.Group group : tracks.getGroups()) {
            if (group.getType() != type) continue;
            for (int i = 0; i < group.length; i++) {
                if (group.isTrackSupported(i)) result.add(new TrackRef(group, group.getMediaTrackGroup(), i));
            }
        }
        return result;
    }

    private static String trackLabel(Format format, int position, boolean subtitle) {
        if (format != null) {
            if (format.label != null && !format.label.isEmpty()) return format.label;
            if (format.language != null && !format.language.isEmpty()) return format.language;
        }
        return (subtitle ? "Legenda " : "Áudio ") + (position + 1);
    }

    private String buildCapabilitiesJson() {
        JSONObject caps = new JSONObject();
        try {
            JSONArray audio = new JSONArray();
            List<TrackRef> audioTracks = collectTracks(C.TRACK_TYPE_AUDIO);
            for (int i = 0; i < audioTracks.size(); i++) {
                TrackRef ref = audioTracks.get(i);
                JSONObject item = new JSONObject();
                item.put("id", i);
                item.put("selected", ref.owner.isTrackSelected(ref.index));
                item.put("label", trackLabel(ref.group.getFormat(ref.index), i, false));
                audio.put(item);
            }
            JSONArray subtitles = new JSONArray();
            List<TrackRef> textTracks = collectTracks(C.TRACK_TYPE_TEXT);
            for (int i = 0; i < textTracks.size(); i++) {
                TrackRef ref = textTracks.get(i);
                JSONObject item = new JSONObject();
                item.put("id", i);
                item.put("selected", ref.owner.isTrackSelected(ref.index));
                item.put("label", trackLabel(ref.group.getFormat(ref.index), i, true));
                subtitles.put(item);
            }
            caps.put("audio", audio);
            caps.put("subtitles", subtitles);
            // Qualidade: o ExoPlayer adapta sozinho (HLS/ABR); lista vazia = Automática.
            caps.put("qualities", new JSONArray());
        } catch (JSONException ignored) {
            // mantém o objeto com o que já foi preenchido
        }
        return caps.toString();
    }

    private void selectTrack(int type, int id) {
        if (player == null) return;
        TrackSelectionParameters.Builder builder = player.getTrackSelectionParameters().buildUpon();
        if (id < 0) {
            if (type == C.TRACK_TYPE_TEXT) builder.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true);
            if (type == C.TRACK_TYPE_AUDIO) builder.setTrackTypeDisabled(C.TRACK_TYPE_AUDIO, false);
            player.setTrackSelectionParameters(builder.build());
            return;
        }
        List<TrackRef> refs = collectTracks(type);
        if (id >= refs.size()) return;
        TrackRef ref = refs.get(id);
        builder.setTrackTypeDisabled(type, false);
        builder.setOverrideForType(new TrackSelectionOverride(ref.group, ref.index));
        player.setTrackSelectionParameters(builder.build());
    }

    /** Ponte chamada pelo app web como window.LeveIPTVNative. */
    private final class NativeBridge {
        @JavascriptInterface
        public boolean available() {
            return true;
        }

        /** ID estável da TV Android (ANDROID_ID com prefixo ATV-), usado na ativação. */
        @JavascriptInterface
        public String deviceId() {
            try {
                String androidId = Settings.Secure.getString(
                        getContentResolver(), Settings.Secure.ANDROID_ID);
                if (androidId == null) return "";
                String clean = androidId.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
                if (clean.isEmpty()) return "";
                if (clean.length() > 60) clean = clean.substring(0, 60);
                return "ATV-" + clean;
            } catch (RuntimeException error) {
                return "";
            }
        }

        @JavascriptInterface
        public void open(final String url, final boolean live, final double startAtSeconds) {
            runOnUiThread(() -> openNative(url, live, startAtSeconds));
        }

        @JavascriptInterface
        public void play() {
            runOnUiThread(() -> {
                if (player != null) {
                    player.play();
                    nativePaused = false;
                }
            });
        }

        @JavascriptInterface
        public void pause() {
            runOnUiThread(() -> {
                if (player != null) player.pause();
                nativePaused = true;
            });
        }

        @JavascriptInterface
        public void seek(final double seconds) {
            runOnUiThread(() -> {
                if (player != null && !nativeLive) player.seekTo(Math.max(0, (long) (seconds * 1000)));
            });
        }

        @JavascriptInterface
        public void setVolume(final double value) {
            nativeVolume = (float) Math.max(0, Math.min(1, value));
            runOnUiThread(() -> {
                if (player != null) player.setVolume(nativeVolume);
            });
        }

        @JavascriptInterface
        public void stop() {
            runOnUiThread(MainActivity.this::closeNative);
        }

        @JavascriptInterface
        public String state() {
            return buildStateJson();
        }

        @JavascriptInterface
        public String capabilities() {
            // Cache atualizado na thread da UI (ExoPlayer não pode ser lido aqui).
            return nativeCapabilitiesJson;
        }

        @JavascriptInterface
        public void selectAudio(final int id) {
            runOnUiThread(() -> selectTrack(C.TRACK_TYPE_AUDIO, id));
        }

        @JavascriptInterface
        public void selectSubtitle(final int id) {
            runOnUiThread(() -> selectTrack(C.TRACK_TYPE_TEXT, id));
        }

        @JavascriptInterface
        public void selectQuality(final int id) {
            // O ExoPlayer escolhe a qualidade automaticamente; a lista vem vazia.
        }

        /**
         * Diz se existe decodificador de vídeo HEVC Main10 para 4K (3840x2160@24).
         * TVBOX antigas (ex.: Allwinner V88mini) só decodificam HEVC até 1080p:
         * nesses aparelhos o app web toca a versão HD dos filmes "(4K)".
         */
        @JavascriptInterface
        public boolean supportsHevc4k() {
            try {
                MediaCodecList list = new MediaCodecList(MediaCodecList.REGULAR_CODECS);
                for (MediaCodecInfo info : list.getCodecInfos()) {
                    if (info.isEncoder()) continue;
                    for (String type : info.getSupportedTypes()) {
                        if (!"video/hevc".equalsIgnoreCase(type)) continue;
                        MediaCodecInfo.CodecCapabilities caps = info.getCapabilitiesForType(type);
                        if (caps == null) continue;
                        boolean main10 = false;
                        MediaCodecInfo.CodecProfileLevel[] levels = caps.profileLevels;
                        if (levels != null) {
                            for (MediaCodecInfo.CodecProfileLevel level : levels) {
                                int profile = level.profile;
                                if (profile == MediaCodecInfo.CodecProfileLevel.HEVCProfileMain10
                                        || profile == MediaCodecInfo.CodecProfileLevel.HEVCProfileMain10HDR10
                                        || profile == MediaCodecInfo.CodecProfileLevel.HEVCProfileMain10HDR10Plus) {
                                    main10 = true;
                                    break;
                                }
                            }
                        }
                        if (!main10) continue;
                        MediaCodecInfo.VideoCapabilities video = caps.getVideoCapabilities();
                        if (video != null && video.areSizeAndRateSupported(3840, 2160, 24)) return true;
                    }
                }
            } catch (RuntimeException | LinkageError ignored) {
                // Sem lista de codecs: trata como sem suporte e usa o fallback em HD.
            }
            return false;
        }

        @JavascriptInterface
        public void exit() {
            runOnUiThread(MainActivity.this::finish);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.resumeTimers();
            webView.onResume();
            webView.requestFocus();
            // Avisa o player web para reexibir os controles ao voltar do segundo plano.
            webView.evaluateJavascript(FOREGROUND_JS, null);
        }
        hideSystemUi();
    }

    @Override
    protected void onPause() {
        pauseMedia();
        if (webView != null) {
            webView.onPause();
            webView.pauseTimers();
        }
        super.onPause();
    }

    @Override
    protected void onStop() {
        pauseMedia();
        super.onStop();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideSystemUi();
            if (webView != null && !webView.hasFocus()) webView.requestFocus();
        }
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (webView != null) {
            if (keyCode == KeyEvent.KEYCODE_BACK) {
                dispatchKey("Escape");
                return true;
            }
            String mapped = null;
            switch (keyCode) {
                case KeyEvent.KEYCODE_CHANNEL_UP:
                    mapped = "ChannelUp";
                    break;
                case KeyEvent.KEYCODE_CHANNEL_DOWN:
                    mapped = "ChannelDown";
                    break;
                case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
                    mapped = "MediaPlayPause";
                    break;
                case KeyEvent.KEYCODE_MEDIA_PLAY:
                    mapped = "MediaPlay";
                    break;
                case KeyEvent.KEYCODE_MEDIA_PAUSE:
                    mapped = "MediaPause";
                    break;
                case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD:
                    mapped = "MediaFastForward";
                    break;
                case KeyEvent.KEYCODE_MEDIA_REWIND:
                    mapped = "MediaRewind";
                    break;
                case KeyEvent.KEYCODE_MEDIA_STOP:
                    mapped = "MediaStop";
                    break;
                default:
                    break;
            }
            if (mapped != null) {
                if (event.getRepeatCount() == 0) dispatchKey(mapped);
                return true;
            }
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onDestroy() {
        mainHandler.removeCallbacks(ticker);
        if (player != null) {
            if (playerView != null) playerView.setPlayer(null);
            player.release();
            player = null;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
