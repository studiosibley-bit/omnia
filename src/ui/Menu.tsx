import type { LucideIcon } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useRef, type ReactNode } from 'react'
import styles from './Menu.module.css'

export interface MenuItem {
  label: string
  icon?: LucideIcon
  onSelect: () => void
  danger?: boolean
  /**
   * Set for items that open a dialog. The action then runs after the menu has
   * fully closed, so the menu doesn't pull focus back from the dialog.
   */
  opensDialog?: boolean
}

/** An accessible dropdown menu (keyboard and screen-reader friendly via Radix). */
export function Menu({
  trigger,
  items,
  align = 'end',
}: {
  trigger: ReactNode
  items: MenuItem[]
  align?: 'start' | 'end'
}) {
  const deferred = useRef<(() => void) | null>(null)

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className={styles.content}
          align={align}
          sideOffset={6}
          onCloseAutoFocus={(e) => {
            const action = deferred.current
            deferred.current = null
            if (action) {
              e.preventDefault() // let the dialog own focus instead of the trigger
              action()
            }
          }}
        >
          {items.map(({ label, icon: Icon, onSelect, danger, opensDialog }) => (
            <DropdownMenu.Item
              key={label}
              className={`${styles.item} ${danger ? styles.danger : ''}`}
              onSelect={() => {
                if (opensDialog) deferred.current = onSelect
                else onSelect()
              }}
            >
              {Icon && <Icon size={15} aria-hidden="true" />}
              {label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
