import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

import '../models/house.dart';

class ViewerScreen extends StatefulWidget {
  const ViewerScreen({super.key, required this.house});

  final House house;

  @override
  State<ViewerScreen> createState() => _ViewerScreenState();
}

class _ViewerScreenState extends State<ViewerScreen> {
  double _progress = 0;

  @override
  void initState() {
    super.initState();
    WakelockPlus.enable(); // que la pantalla no se apague dentro del visor
  }

  @override
  void dispose() {
    WakelockPlus.disable();
    _setVrChrome(false);
    super.dispose();
  }

  /// En modo VR: horizontal + pantalla completa. Fuera de VR: libre.
  Future<void> _setVrChrome(bool vr) async {
    if (vr) {
      await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
      await SystemChrome.setPreferredOrientations([
        DeviceOrientation.landscapeLeft,
        DeviceOrientation.landscapeRight,
      ]);
    } else {
      await SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
      await SystemChrome.setPreferredOrientations(DeviceOrientation.values);
    }
  }

  @override
  Widget build(BuildContext context) {
    final h = widget.house;
    final url = WebUri.uri(Uri(
      scheme: 'http',
      host: 'localhost',
      port: 8080,
      path: '/index.html',
      queryParameters: {
        'model': 'models/${h.glbFile}',
        'name': h.name,
        'eye': h.eyeHeight.toString(),
      },
    ));

    return Scaffold(
      backgroundColor: Colors.black,
      body: SafeArea(
        top: false,
        bottom: false,
        child: Stack(
          children: [
            InAppWebView(
              initialUrlRequest: URLRequest(url: url),
              initialSettings: InAppWebViewSettings(
                javaScriptEnabled: true,
                mediaPlaybackRequiresUserGesture: false,
                allowsInlineMediaPlayback: true,
                supportZoom: false,
                disableContextMenu: true,
                transparentBackground: false,
                useHybridComposition: true,
                // Mientras desarrollas, evita que cachee JS/GLB viejos:
                cacheEnabled: false,
              ),
              onWebViewCreated: (controller) {
                controller.addJavaScriptHandler(
                  handlerName: 'onModeChange',
                  callback: (args) {
                    final mode = args.isNotEmpty ? args.first : null;
                    _setVrChrome(mode == 'vr');
                  },
                );
                controller.addJavaScriptHandler(
                  handlerName: 'onExit',
                  callback: (_) {
                    if (mounted) Navigator.of(context).maybePop();
                  },
                );
              },
              onProgressChanged: (_, p) => setState(() => _progress = p / 100),
              onConsoleMessage: (_, msg) =>
                  debugPrint('[three] ${msg.messageLevel}: ${msg.message}'),
            ),
            if (_progress < 1)
              LinearProgressIndicator(value: _progress, minHeight: 2),
          ],
        ),
      ),
    );
  }
}
