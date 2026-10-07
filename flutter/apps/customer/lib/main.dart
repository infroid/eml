import 'package:eml_core/eml_core.dart';
import 'package:flutter/material.dart';
import 'customer_shell.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const CustomerApp());
}

class CustomerApp extends StatelessWidget {
  const CustomerApp({super.key});
  @override
  Widget build(BuildContext context) => EmlBootstrap(staff: false, builder: (session) => CustomerShell(session: session));
}
