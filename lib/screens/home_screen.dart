import 'package:flutter/material.dart';

import '../models/house.dart';
import 'viewer_screen.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Elige una casa')),
      body: ListView.separated(
        padding: const EdgeInsets.all(16),
        itemCount: kHouses.length,
        separatorBuilder: (_, __) => const SizedBox(height: 12),
        itemBuilder: (context, i) => _HouseCard(house: kHouses[i]),
      ),
    );
  }
}

class _HouseCard extends StatelessWidget {
  const _HouseCard({required this.house});

  final House house;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => Navigator.of(context).push(
          MaterialPageRoute(builder: (_) => ViewerScreen(house: house)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            AspectRatio(
              aspectRatio: 16 / 9,
              child: house.thumbnail == null
                  ? _Placeholder(color: scheme.primaryContainer)
                  : Image.asset(
                      house.thumbnail!,
                      fit: BoxFit.cover,
                      errorBuilder: (_, __, ___) =>
                          _Placeholder(color: scheme.primaryContainer),
                    ),
            ),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(house.name,
                      style: Theme.of(context).textTheme.titleLarge),
                  const SizedBox(height: 4),
                  Text(house.description),
                  const SizedBox(height: 12),
                  Row(
                    children: const [
                      Icon(Icons.view_in_ar, size: 18),
                      SizedBox(width: 6),
                      Text('Ver recorrido 3D / VR'),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Placeholder extends StatelessWidget {
  const _Placeholder({required this.color});

  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      color: color,
      alignment: Alignment.center,
      child: const Icon(Icons.house_outlined, size: 56),
    );
  }
}
