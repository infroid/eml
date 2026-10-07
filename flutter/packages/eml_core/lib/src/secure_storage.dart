import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'failure.dart';

abstract interface class SecretStore {
  Future<String?> read(String key);
  Future<void> write(String key, String value);
  Future<void> delete(String key);
  Future<void> clear();
}

class NativeSecretStore extends ChangeNotifier implements SecretStore {
  NativeSecretStore({FlutterSecureStorage? storage})
      : _storage = storage ?? const FlutterSecureStorage(
          aOptions: AndroidOptions(resetOnError: false),
          iOptions: IOSOptions(accessibility: KeychainAccessibility.unlocked_this_device),
        );
  final FlutterSecureStorage _storage;
  bool locked = false;

  Future<T> _guard<T>(Future<T> Function() operation) async {
    try {
      return await operation();
    } catch (_) {
      locked = true;
      notifyListeners();
      throw const EmlFailure('SECURE_STORAGE_UNAVAILABLE');
    }
  }

  @override
  Future<String?> read(String key) => _guard(() => _storage.read(key: key));
  @override
  Future<void> write(String key, String value) => _guard(() => _storage.write(key: key, value: value));
  @override
  Future<void> delete(String key) => _guard(() => _storage.delete(key: key));
  @override
  Future<void> clear() => _guard(_storage.deleteAll);
}

class SecureSessionStorage extends LocalStorage {
  const SecureSessionStorage(this.store);
  final SecretStore store;
  static const _key = 'eml.auth.session.v1';

  @override
  Future<void> initialize() async {
    await store.read(_key);
  }
  @override
  Future<bool> hasAccessToken() async => await store.read(_key) != null;
  @override
  Future<String?> accessToken() => store.read(_key);
  @override
  Future<void> persistSession(String persistSessionString) => store.write(_key, persistSessionString);
  @override
  Future<void> removePersistedSession() => store.delete(_key);
}

class SecurePkceStorage extends GotrueAsyncStorage {
  SecurePkceStorage(this.store);
  final SecretStore store;
  @override
  Future<String?> getItem({required String key}) => store.read('eml.pkce.$key');
  @override
  Future<void> setItem({required String key, required String value}) => store.write('eml.pkce.$key', value);
  @override
  Future<void> removeItem({required String key}) => store.delete('eml.pkce.$key');
}
