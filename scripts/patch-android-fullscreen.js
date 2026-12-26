/* Pantalla completa real en Android (v2.3.2): notch/cámara frontal.
   La carpeta android/ la genera Capacitor en CI (cap add android +
   cap sync), así que este parche corre solo tras cada sync gracias
   al hook "capacitor:sync:after" de package.json. Es idempotente:
   si android/ no existe (web) no hace nada, y si ya parcheó, no
   duplica. Sin esto, Android deja la franja blanca del sistema
   junto al notch y las barras no toman el color del juego. */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const android = path.join(root, 'android');
if (!fs.existsSync(android)) { console.log('[fullscreen] sin carpeta android/, nada que parchear'); process.exit(0); }

const GAME_COLOR = '#2aa9f2'; // cielo de Pou, mismo theme-color web

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
const files = walk(path.join(android, 'app', 'src', 'main'));

/* 1) MainActivity: edge-to-edge + inmersivo pegajoso + barras del
      color del juego (nunca blancas), reaplicado al recuperar foco. */
const main = files.find(f => f.endsWith('MainActivity.java'));
if (main) {
  let java = fs.readFileSync(main, 'utf8');
  if (!java.includes('aplicarPantallaCompleta')) {
    java = java.replace(/(package [^;]+;)/, `$1
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;`);
    const metodos = `
    // Pantalla completa con notch/cámara (v2.3.2): el juego dibuja
    // también bajo el recorte y las barras del sistema se ocultan;
    // si aparecen (deslizar), llevan el color del juego, no blanco.
    private void aplicarPantallaCompleta() {
        Window w = getWindow();
        w.setStatusBarColor(Color.parseColor("${GAME_COLOR}"));
        w.setNavigationBarColor(Color.parseColor("${GAME_COLOR}"));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(lp);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            w.setDecorFitsSystemWindows(false);
            WindowInsetsController c = w.getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            w.getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) aplicarPantallaCompleta();
    }
`;
    if (/protected void onCreate/.test(java)) {
      java = java.replace(/(super\.onCreate\([^)]*\);)/, '$1\n        aplicarPantallaCompleta();');
    } else {
      java = java.replace(/(public class MainActivity[^{]*\{)/, `$1
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        aplicarPantallaCompleta();
    }
`);
    }
    java = java.replace(/\}\s*$/, metodos + '}\n');
    fs.writeFileSync(main, java);
    console.log('[fullscreen] MainActivity parcheada:', path.relative(root, main));
  }
}

/* 2) styles.xml: cutout shortEdges + barras color del juego desde
      el arranque (sin destello blanco antes de que corra Java). */
for (const styles of files.filter(f => f.endsWith('styles.xml'))) {
  let xml = fs.readFileSync(styles, 'utf8');
  if (xml.includes('windowLayoutInDisplayCutoutMode')) continue;
  const items = `
        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>
        <item name="android:statusBarColor">${GAME_COLOR}</item>
        <item name="android:navigationBarColor">${GAME_COLOR}</item>
        <item name="android:windowLightStatusBar">false</item>
        <item name="android:windowLightNavigationBar">false</item>
        <item name="android:windowBackground">${GAME_COLOR}</item>`;
  // Solo en el estilo principal de la app (el primero con parent).
  xml = xml.replace(/(<style name="AppTheme[^"]*"[^>]*>)/, '$1' + items);
  fs.writeFileSync(styles, xml);
  console.log('[fullscreen] styles parcheado:', path.relative(root, styles));
}
console.log('[fullscreen] listo: notch/cámara sin línea blanca');
