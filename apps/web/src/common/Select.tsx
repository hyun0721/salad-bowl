import { useState } from 'react'
import {
  Button, FieldError, Label, ListBox, ListBoxItem,
  Select as AriaSelect, SelectValue, type SelectProps,
} from 'react-aria-components'
import Icon, { type IconName } from './Icon'
import { ResponsiveOverlay } from './ResponsiveOverlay'
import { useNarrowWhileOpen } from './useMediaQuery'
import styles from './Select.module.css'

type Item = { id: string | number; label: string; icon?: IconName }

function ItemLabel({ item }: { item: Item }) {
  return item.icon ? <span className={styles.withIcon}><Icon name={item.icon} size={18} />{item.label}</span> : <>{item.label}</>
}
type Props = {
  placeholder?: string
  isDisabled?: boolean
  /** 넘기면 필수 칸이 된다. 고르지 않고 폼을 제출하면 칸 아래에 이 문구를 보이고 포커스를 옮긴다.
   *  항목이 300개를 넘으면 RAC가 검증용 select를 그리지 않아 동작하지 않는다. */
  requiredMessage?: string
  label: string
  variant?: 'inline' | 'field'
  items: Item[]
  selectedKey: SelectProps<Item>['selectedKey']
  onSelectionChange: SelectProps<Item>['onSelectionChange']
}

export default function Select({ label, items, selectedKey, onSelectionChange, variant = 'inline', placeholder, isDisabled, requiredMessage }: Props) {
  const [open, setOpen] = useState(false)
  const mobile = useNarrowWhileOpen(open)
  const list = (
    <ListBox items={items} className={mobile ? `${styles.list} ${styles.sheetList}` : styles.list} aria-label={label}>
      {(item) => (
        <ListBoxItem id={item.id} textValue={item.label} className={styles.item}>
          {({ isSelected }) => <><span><ItemLabel item={item} /></span>{isSelected && <Icon name="check" size={18} />}</>}
        </ListBoxItem>
      )}
    </ListBox>
  )

  return (
    <AriaSelect placeholder={placeholder} isDisabled={isDisabled} isRequired={requiredMessage !== undefined} validationBehavior="native" selectedKey={selectedKey} onSelectionChange={onSelectionChange} data-variant={variant}
      className={variant === 'field' ? `${styles.select} ${styles.field}` : styles.select}
      onOpenChange={setOpen}>
      <Label className={styles.label}>{label}</Label>
      <Button className={styles.trigger}>
        <SelectValue<Item> className={styles.value}>
          {({ selectedItem, defaultChildren }) => selectedItem ? <ItemLabel item={selectedItem} /> : defaultChildren}
        </SelectValue>
        <span className={styles.chevron}><Icon name="chevron-down" size={18} /></span>
      </Button>
      <FieldError className={styles.error}>
        {({ validationDetails, defaultChildren }) => validationDetails.valueMissing ? requiredMessage : defaultChildren}
      </FieldError>
      <ResponsiveOverlay mobile={mobile} title={label} dialog={false}>{list}</ResponsiveOverlay>
    </AriaSelect>
  )
}
