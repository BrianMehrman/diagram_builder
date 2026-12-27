import { Html } from '@react-three/drei'

/** Names the type of an edge of the selected node */
export function EdgeTypeLabel({
  type,
  position,
}: {
  type: string
  position: [number, number, number]
}) {
  return (
    <Html position={position} center style={{ pointerEvents: 'none' }}>
      <div
        style={{
          background: 'rgba(0,0,0,0.7)',
          color: '#fff',
          padding: '2px 6px',
          borderRadius: '4px',
          fontSize: '10px',
          whiteSpace: 'nowrap',
        }}
      >
        {type}
      </div>
    </Html>
  )
}
