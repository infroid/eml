import 'dart:convert';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:uuid/uuid.dart';
import 'failure.dart';
import 'secure_storage.dart';
import 'session_scope.dart';

typedef Json = Map<String, dynamic>;

class PendingCommand {
  const PendingCommand({required this.method, required this.params, required this.key});
  final String method;
  final Json params;
  final String key;
  Json toJson() => {'method': method, 'params': params, 'key': key};
  factory PendingCommand.fromJson(Json value) => PendingCommand(
    method: value['method'] as String,
    params: Json.from(value['params'] as Map),
    key: value['key'] as String,
  );
}

class EmlApi {
  EmlApi(this.client, this.scope, this.store);
  final SupabaseClient client;
  final SessionScope scope;
  final SecretStore store;
  static const _uuid = Uuid();
  bool _commandInFlight = false;
  String get _pendingKey => 'eml.pending.${scope.account}';

  Future<Json> auth(String operation, [Json params = const {}]) async {
    final ticket = scope.capture();
    try {
      final response = await ticket.guard(() => client.functions.invoke(
        'eml-auth', body: {'operation': operation, ...params},
      ));
      final result = Json.from(response.data as Map);
      if (result['error'] case final Map error) {
        throw EmlFailure(error['code'] as String? ?? 'TEMPORARILY_UNAVAILABLE');
      }
      return result;
    } on FunctionException catch (error) {
      final details = error.details;
      if (details is Map && details['error'] is Map) {
        throw EmlFailure((details['error'] as Map)['code'] as String? ?? 'TEMPORARILY_UNAVAILABLE');
      }
      throw const EmlFailure('TEMPORARILY_UNAVAILABLE');
    }
  }

  Future<T> read<T>(String method, {Json params = const {}, bool public = false}) async {
    final ticket = scope.capture(authenticated: !public);
    try {
      final result = await ticket.guard(() => client.rpc(method, params: params));
      return result as T;
    } on PostgrestException catch (error) {
      throw EmlFailure(error.message);
    }
  }

  Future<PendingCommand?> pending() async {
    final ticket = scope.capture();
    final value = await ticket.guard(() => store.read(_pendingKey));
    return value == null ? null : PendingCommand.fromJson(Json.from(jsonDecode(value) as Map));
  }

  Future<Json> command(String method, Json params) async {
    if (_commandInFlight) throw const EmlFailure('OUTCOME_UNKNOWN');
    _commandInFlight = true;
    try {
      return await _executeCommand(method, params);
    } finally {
      _commandInFlight = false;
    }
  }

  Future<Json> _executeCommand(String method, Json params) async {
    final ticket = scope.capture();
    final storageKey = _pendingKey;
    final existing = await pending();
    if (existing != null &&
        (existing.method != method || jsonEncode(existing.params) != jsonEncode(params))) {
      throw const EmlFailure('OUTCOME_UNKNOWN');
    }
    final command = existing ?? PendingCommand(method: method, params: params, key: _uuid.v4());
    await ticket.guard(() => store.write(storageKey, jsonEncode(command.toJson())));
    try {
      final result = await ticket.guard(() => client.rpc(method, params: {...params, 'p_key': command.key}));
      await ticket.guard(() => store.delete(storageKey));
      return Json.from(result as Map);
    } on PostgrestException catch (error) {
      const definitive = {'AUTH_REQUIRED', 'SETUP_REQUIRED', 'FORBIDDEN_OR_NOT_FOUND', 'VALIDATION_FAILED', 'STALE_VERSION', 'INVALID_TRANSITION', 'QUOTA_EXCEEDED', 'PROOF_REQUIRED', 'PROOF_EXPIRED', 'PROOF_MISMATCH', 'IDEMPOTENCY_CONFLICT', 'GATE_UNRESOLVED'};
      if (definitive.contains(error.message)) {
        await ticket.guard(() => store.delete(storageKey));
        throw EmlFailure(error.message);
      }
      throw const EmlFailure('OUTCOME_UNKNOWN');
    } on EmlFailure {
      rethrow;
    } catch (_) {
      ticket.check();
      throw const EmlFailure('OUTCOME_UNKNOWN');
    }
  }

  Future<Json> retryPending() async {
    final original = await pending();
    if (original == null) throw const EmlFailure('INVALID_TRANSITION');
    return command(original.method, original.params);
  }
}
