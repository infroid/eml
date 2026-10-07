import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:passkeys/exceptions.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:uuid/uuid.dart';
import 'api.dart';
import 'failure.dart';
import 'native_passkeys.dart';
import 'secure_storage.dart';
import 'session_scope.dart';

class OAuthWindow {
  OAuthWindow(this.redirect);
  final Uri redirect;
  DateTime? expires;
  bool accepts(Uri uri) => expires != null && DateTime.now().isBefore(expires!) &&
      uri.scheme == redirect.scheme && uri.host == redirect.host && uri.path == redirect.path;
}

class EmlSession extends ChangeNotifier {
  EmlSession(this.client, this.store, this.scope, this.passkeys, this.oauth, this.backendUrl, this.publishableKey) {
    api = EmlApi(client, scope, store);
    store.addListener(_storageChanged);
    _subscription = client.auth.onAuthStateChange.listen(_authChanged, onError: (Object _) {
      error = const EmlFailure('AUTH_REQUIRED');
      notifyListeners();
    });
  }
  final SupabaseClient client;
  final NativeSecretStore store;
  final SessionScope scope;
  final NativePasskeys passkeys;
  final OAuthWindow oauth;
  final String backendUrl;
  final String publishableKey;
  late final EmlApi api;
  late final StreamSubscription<AuthState> _subscription;
  Json? account;
  EmlFailure? error;
  bool loading = false;
  bool _rejectSignIns = false;
  bool get signedIn => scope.account != null && !store.locked;
  bool get ready => signedIn && account?['setup_complete'] == true;
  bool get phoneVerified => account?['phone_verified'] == true;

  void _storageChanged() {
    if (!store.locked) return;
    scope.replace(null);
    account = null;
    error = const EmlFailure('SECURE_STORAGE_UNAVAILABLE');
    unawaited(passkeys.cancel().catchError((Object _) {}));
    notifyListeners();
  }

  void _authChanged(AuthState state) {
    final user = state.session?.user.id;
    if (user != null && _rejectSignIns) {
      unawaited(client.auth.signOut(scope: SignOutScope.local).catchError((Object _) {}));
      return;
    }
    if (user != scope.account || state.event == AuthChangeEvent.signedOut) {
      scope.replace(user);
      account = null;
      error = null;
      unawaited(passkeys.cancel().catchError((Object _) {}));
      notifyListeners();
    }
    if (user != null) {
      oauth.expires = null;
      unawaited(store.delete('eml.oauth.expires').catchError((Object _) {}));
      unawaited(refresh());
    }
  }

  Future<void> refresh() async {
    if (!signedIn) return;
    final ticket = scope.capture();
    loading = true;
    notifyListeners();
    try {
      final state = await api.auth('session');
      ticket.check();
      account = state;
      error = null;
    } catch (failure) {
      try { ticket.check(); } on EmlFailure { return; }
      account = null;
      error = safeFailure(failure);
    } finally {
      if (scope.account == ticket.account) {
        loading = false;
        notifyListeners();
      }
    }
  }

  Future<void> signIn(OAuthProvider provider) async {
    if (store.locked) throw const EmlFailure('SECURE_STORAGE_UNAVAILABLE');
    _rejectSignIns = false;
    oauth.expires = DateTime.now().add(const Duration(minutes: 5));
    await store.write('eml.oauth.expires', oauth.expires!.toIso8601String());
    final opened = await client.auth.signInWithOAuth(provider, redirectTo: oauth.redirect.toString());
    if (!opened) {
      await cancelSignIn();
      throw const EmlFailure('CANCELLED');
    }
  }

  Future<void> cancelSignIn() async {
    _rejectSignIns = true;
    oauth.expires = null;
    await passkeys.cancel();
    await store.delete('eml.oauth.expires');
    if (!signedIn) await store.clear();
  }

  Future<void> signInWithPasskey() async {
    _rejectSignIns = false;
    try {
      final result = await client.auth.signInWithPasskey(passkeys.authenticator);
      if (result.session == null) throw const EmlFailure('AUTH_REQUIRED');
    } on PasskeyAuthCancelledException {
      throw const EmlFailure('CANCELLED');
    }
  }

  String get _phoneAttemptKey => 'eml.setup.${scope.account}';

  Future<Json?> phoneAttempt() async {
    final ticket = scope.capture();
    final saved = await ticket.guard(() => store.read(_phoneAttemptKey));
    return saved == null ? null : Json.from(jsonDecode(saved) as Map);
  }

  Future<void> clearPhoneAttempt() async {
    final ticket = scope.capture();
    await ticket.guard(() => store.delete(_phoneAttemptKey));
  }

  Future<Json> beginPhone(String phone, String key) async {
    final ticket = scope.capture();
    final storedKey = _phoneAttemptKey;
    final saved = await phoneAttempt();
    final attempt = saved ?? {'phone': phone, 'key': key};
    if (attempt['phone'] != phone || attempt['key'] != key) throw const EmlFailure('OUTCOME_UNKNOWN');
    await ticket.guard(() => store.write(storedKey, jsonEncode(attempt)));
    final result = await api.auth('setup_begin', {'phone': phone, 'idempotency_key': key, 'purpose': 'signup'});
    await ticket.guard(() => store.write(storedKey, jsonEncode({...attempt, 'intent': result})));
    return result;
  }

  Future<void> verifyPhone(String intent, String otp) async {
    final ticket = scope.capture();
    await api.auth('setup_verify', {'intent_id': intent, 'otp': otp});
    ticket.check();
    await clearPhoneAttempt();
    await refresh();
  }

  Future<void> enroll() async {
    final ticket = scope.capture();
    final begin = await api.auth('passkey_enroll_begin');
    final credential = await ticket.guard(() => passkeys.register(Json.from(begin['options'] as Map)));
    await api.auth('passkey_enroll_finish', {'intent_id': begin['intent_id'], 'credential': credential});
    ticket.check();
    await refresh();
  }

  Future<String> proof(String listing, int revision) async {
    final ticket = scope.capture();
    final begin = await api.auth('action_begin', {'action': 'submit_listing_revision', 'listing_id': listing, 'revision': revision});
    final credential = await ticket.guard(() => passkeys.confirm(Json.from(begin['options'] as Map)));
    final finish = await api.auth('action_finish', {'intent_id': begin['intent_id'], 'credential': credential});
    ticket.check();
    return finish['proof_id'] as String;
  }

  Future<void> signOut() async {
    _rejectSignIns = true;
    scope.replace(null);
    account = null;
    oauth.expires = null;
    notifyListeners();
    await passkeys.cancel().catchError((Object _) {});
    try {
      await client.auth.signOut(scope: SignOutScope.local);
    } finally {
      await store.clear();
    }
  }

  static String newIntentKey() => const Uuid().v4();

  @override
  void dispose() {
    store.removeListener(_storageChanged);
    unawaited(_subscription.cancel());
    super.dispose();
  }
}
