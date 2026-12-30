import { describe, expect, it } from 'vitest'
import { createDrawioExporter } from '../drawio.js'
import { createGLTFExporter } from '../gltf.js'
import { createMermaidExporter } from '../mermaid.js'
import { createPlantUMLExporter } from '../plantuml.js'
import { createPNGExporter } from '../png.js'
import { createSVGExporter } from '../svg.js'

// Downloads and the API depend on these: a changed extension or type breaks the saved file
describe('export formats', () => {
  it.each([
    [createDrawioExporter(), 'drawio', 'Draw.io', 'drawio', 'application/vnd.jgraph.mxfile'],
    [createGLTFExporter(), 'gltf', 'GLTF', 'gltf', 'model/gltf+json'],
    [createMermaidExporter(), 'mermaid', 'Mermaid', 'mmd', 'text/x-mermaid'],
    [createPlantUMLExporter(), 'plantuml', 'PlantUML', 'puml', 'text/x-plantuml'],
    [createPNGExporter(), 'png', 'PNG Image', 'png', 'image/png'],
    [createSVGExporter(), 'svg', 'SVG', 'svg', 'image/svg+xml'],
  ])('%#: %o', (exporter, id, name, extension, mimeType) => {
    expect(exporter).toMatchObject({ id, name, extension, mimeType })
  })
})
