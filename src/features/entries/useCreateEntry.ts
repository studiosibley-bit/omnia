import { useNavigate } from 'react-router'
import { createEntity } from '../../core/ops'
import { useActions } from '../../state/react'

/** Create a new entry of a type and open it with the title ready to type over. */
export function useCreateEntry() {
  const { perform } = useActions()
  const navigate = useNavigate()
  return (spaceId: string, typeId: string, typeName: string) => {
    const result = perform(`New ${typeName.toLowerCase()}`, (ctx, doc) =>
      createEntity(doc!, { typeId, title: '' }, ctx),
    )
    if (result) navigate(`/space/${spaceId}/entry/${result.entity.id}`, { state: { isNew: true } })
  }
}
