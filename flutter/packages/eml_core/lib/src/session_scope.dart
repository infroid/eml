import 'failure.dart';

class SessionScope {
  String? _account;
  int _generation = 0;
  String? get account => _account;
  int get generation => _generation;

  void replace(String? account) {
    _account = account;
    _generation++;
  }

  SessionTicket capture({bool authenticated = true}) {
    if (authenticated && _account == null) {
      throw const EmlFailure('AUTH_REQUIRED');
    }
    return SessionTicket(this, _account, _generation);
  }
}

class SessionTicket {
  const SessionTicket(this._scope, this.account, this._generation);
  final SessionScope _scope;
  final String? account;
  final int _generation;

  void check() {
    if (_scope.generation != _generation || _scope.account != account) {
      throw const EmlFailure('SESSION_CHANGED');
    }
  }

  Future<T> guard<T>(Future<T> Function() action) async {
    check();
    final result = await action();
    check();
    return result;
  }
}
