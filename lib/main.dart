import 'package:flutter/material.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';

import 'screens/home_screen.dart';

final InAppLocalhostServer localhostServer = InAppLocalhostServer(
  documentRoot: 'assets/web',
  port: 8080,
);

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  if (!localhostServer.isRunning()) {
    await localhostServer.start();
  }
  runApp(const RecorridosApp());
}

class RecorridosApp extends StatelessWidget {
  const RecorridosApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Recorridos 3D',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorSchemeSeed: const Color(0xFF2F6F6B),
      ),
      home: const HomeScreen(),
    );
  }
}
