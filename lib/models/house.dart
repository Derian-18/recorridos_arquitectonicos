class House {
  const House({
    required this.id,
    required this.name,
    required this.description,
    required this.glbFile,
    this.thumbnail,
    this.eyeHeight = 1.6,
  });

  final String id;
  final String name;
  final String description;

  /// Nombre del archivo dentro de assets/web/models/ (ej. "casa_demo.glb").
  final String glbFile;

  /// Ruta de la miniatura en assets (ej. "assets/images/casa_demo.jpg"). Opcional.
  final String? thumbnail;

  /// Altura de los ojos en metros (el modelo debe estar exportado en metros).
  final double eyeHeight;
}

/// Catálogo inicial. Para agregar una casa: copia su .glb a assets/web/models/
/// y añade una entrada aquí.
const List<House> kHouses = [
  House(
    id: 'demo',
    name: 'Casa demo',
    description: 'Planta de prueba: sala, recámara y puerta de entrada.',
    glbFile: 'casa_demo.glb',
  ),
  // House(
  //   id: 'moderna',
  //   name: 'Casa moderna',
  //   description: 'Dos niveles, 3 recámaras.',
  //   glbFile: 'casa_moderna.glb',
  //   thumbnail: 'assets/images/casa_moderna.jpg',
  // ),
];
