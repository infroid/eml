import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'failure.dart';
import 'native_passkeys.dart';
import 'secure_storage.dart';
import 'session.dart';
import 'session_scope.dart';

class AppConfig {
  const AppConfig({required this.url, required this.key, required this.redirect});
  final String url;
  final String key;
  final String redirect;

  static AppConfig fromEnvironment({required bool staff}) {
    const url = String.fromEnvironment('SUPABASE_URL');
    const key = String.fromEnvironment('SUPABASE_PUBLISHABLE_KEY');
    const approvedRef = String.fromEnvironment('EML_PROJECT_REF');
    final uri = Uri.tryParse(url);
    final local = uri != null && {'127.0.0.1', 'localhost', '10.0.2.2'}.contains(uri.host);
    if (uri == null || key.isEmpty || (!local && (uri.scheme != 'https' || approvedRef.isEmpty || uri.host != '$approvedRef.supabase.co'))) {
      throw const EmlFailure('CONFIGURATION_REQUIRED');
    }
    return AppConfig(url: url, key: key, redirect: 'in.easemylease.${staff ? 'staff' : 'customer'}://auth-callback');
  }
}

Future<EmlSession> initializeEml(AppConfig config) async {
  final store = NativeSecretStore();
  await store.write('eml.secure.probe', '1');
  if (await store.read('eml.secure.probe') != '1') throw const EmlFailure('SECURE_STORAGE_UNAVAILABLE');
  await store.delete('eml.secure.probe');
  final oauth = OAuthWindow(Uri.parse(config.redirect));
  final savedWindow = await store.read('eml.oauth.expires');
  oauth.expires = savedWindow == null ? null : DateTime.tryParse(savedWindow);
  await Supabase.initialize(
    url: config.url, publishableKey: config.key,
    authOptions: FlutterAuthClientOptions(
      localStorage: SecureSessionStorage(store), pkceAsyncStorage: SecurePkceStorage(store),
      authFlowType: AuthFlowType.pkce, detectSessionInUriPredicate: oauth.accepts,
    ),
  );
  final client = Supabase.instance.client;
  final scope = SessionScope()..replace(client.auth.currentUser?.id);
  final session = EmlSession(client, store, scope, NativePasskeys(), oauth, config.url, config.key);
  await session.refresh();
  return session;
}

class EmlBootstrap extends StatefulWidget {
  const EmlBootstrap({super.key, required this.staff, required this.builder});
  final bool staff;
  final Widget Function(EmlSession session) builder;
  @override
  State<EmlBootstrap> createState() => _EmlBootstrapState();
}

class _EmlBootstrapState extends State<EmlBootstrap> {
  EmlSession? session;
  Object? failure;
  @override
  void initState() {
    super.initState();
    _initialize();
  }

  Future<void> _initialize() async {
    try {
      final result = await initializeEml(AppConfig.fromEnvironment(staff: widget.staff));
      if (!mounted) { result.dispose(); return; }
      setState(() => session = result);
    } catch (error) {
      if (mounted) setState(() => failure = error);
    }
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: widget.staff ? 'EaseMyLease Staff' : 'EaseMyLease',
    theme: ThemeData(colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xff185b52)), useMaterial3: true),
    home: session != null ? ListenableBuilder(
      listenable: session!, builder: (context, _) => session!.store.locked
          ? const Scaffold(body: SafeArea(child: Center(child: Padding(padding: EdgeInsets.all(24), child: Text('Secure storage is unavailable. Unlock your device and restart. Credentials are never stored in plaintext.')))))
          : KeyedSubtree(key: ValueKey(session!.scope.generation), child: widget.builder(session!)),
    ) : Scaffold(
      appBar: AppBar(title: Text(widget.staff ? 'EaseMyLease Staff' : 'EaseMyLease')),
      body: Center(child: Padding(padding: const EdgeInsets.all(24), child: failure == null
          ? const CircularProgressIndicator(semanticsLabel: 'Starting securely')
          : Text(failure is EmlFailure && (failure as EmlFailure).code == 'CONFIGURATION_REQUIRED'
              ? 'Development setup required. Configure the approved EML backend URL, publishable key, and project reference. No account or listing actions are enabled.'
              : safeFailure(failure!).message))),
    ),
  );
}
