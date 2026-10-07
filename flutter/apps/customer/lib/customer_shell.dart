import 'package:eml_core/eml_core.dart';
import 'package:flutter/material.dart';
import 'browse_page.dart';
import 'my_listings_page.dart';

class CustomerShell extends StatefulWidget {
  const CustomerShell({super.key, required this.session});
  final EmlSession session;
  @override
  State<CustomerShell> createState() => _CustomerShellState();
}

class _CustomerShellState extends State<CustomerShell> with WidgetsBindingObserver {
  int tab = 0;
  bool obscured = false;
  @override
  void initState() { super.initState(); WidgetsBinding.instance.addObserver(this); }
  @override
  void dispose() { WidgetsBinding.instance.removeObserver(this); super.dispose(); }
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    setState(() => obscured = state != AppLifecycleState.resumed);
    if (state == AppLifecycleState.resumed) widget.session.refresh();
  }
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(['Find your next place', 'My listings', 'Account'][tab])),
    body: SafeArea(child: obscured ? const Center(child: Text('Unlock the app to continue')) : switch (tab) {
      0 => BrowsePage(session: widget.session, signIn: () => setState(() => tab = 2)),
      1 => widget.session.ready ? MyListingsPage(session: widget.session) : AuthPanel(session: widget.session),
      _ => AuthPanel(session: widget.session),
    }),
    bottomNavigationBar: NavigationBar(selectedIndex: tab, onDestinationSelected: (value) => setState(() => tab = value), destinations: const [
      NavigationDestination(icon: Icon(Icons.search), label: 'Browse'),
      NavigationDestination(icon: Icon(Icons.home_work_outlined), label: 'My listings'),
      NavigationDestination(icon: Icon(Icons.person_outline), label: 'Account'),
    ]),
  );
}
