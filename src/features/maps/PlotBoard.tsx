/**
 * A story's plot board inside the planner (D54): the story's own whiteboard
 * map, loaded on demand like the map page (the canvas library is large).
 */
import { ReactFlowProvider } from '@xyflow/react'
import type { MindMap } from '../../core/model/types'
import { MapCanvas } from './MapCanvas'
import styles from './MapCanvas.module.css'

export default function PlotBoard({ map }: { map: MindMap }) {
  return (
    <div className={styles.plotBoard}>
      <ReactFlowProvider key={map.id}>
        <MapCanvas map={map} />
      </ReactFlowProvider>
    </div>
  )
}
