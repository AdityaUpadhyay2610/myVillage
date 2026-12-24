import type { SkySpecification, StyleSpecification } from 'maplibre-gl'
import { ESRI_TILE_TEMPLATE } from './geo'

export function createSatelliteStyle(): StyleSpecification {
  return {
    version: 8,
    sources: {
      'esri-world-imagery': {
        type: 'raster',
        tiles: [ESRI_TILE_TEMPLATE],
        tileSize: 256,
        // Esri World Imagery has real imagery for Basudewa up to z18;
        // z19+ returns a grey "Map data not yet available" placeholder tile.
        // Setting maxzoom: 18 lets MapLibre cleanly over-zoom z18 tiles instead.
        maxzoom: 18,
        attribution:
          'Imagery © Esri, Maxar, Earthstar Geographics, GIS User Community',
      },
    },
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: { 'background-color': '#233238' },
      },
      {
        id: 'satellite-tiles',
        type: 'raster',
        source: 'esri-world-imagery',
        minzoom: 0,
        maxzoom: 22,
        paint: {
          'raster-contrast': 0.08,
          'raster-saturation': -0.08,
          'raster-brightness-min': 0.02,
          'raster-brightness-max': 0.94,
        },
      },
    ],
  }
}

export const MAP_SKY_SPEC: SkySpecification = {
  'sky-color': '#364d57',
  'sky-horizon-blend': 0.45,
  'horizon-color': '#6f8187',
  'horizon-fog-blend': 0.7,
  'fog-color': '#41555c',
  'fog-ground-blend': 0.25,
}
