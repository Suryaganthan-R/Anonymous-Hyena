/*
 * From Uiverse.io by vikramsinghnegi - https://uiverse.io/vikramsinghnegi/sharp-cheetah-12
 * MIT License, Copyright (c) vikramsinghnegi (vikram singh )
 */
import './ThemeSwitch.css'

/** Off shows the cyber theme; on shows the light Neobrutalism theme. */
function ThemeSwitch({ theme, onChange }) {
  return (
    <div className="theme-switch-slot">
      <div className="theme-switch">
        <input
          type="checkbox"
          role="switch"
          aria-label="Light mode"
          checked={theme === 'neobrutalism'}
          onChange={(event) => onChange(event.target.checked ? 'neobrutalism' : 'cyber')}
        />
        <label><i /></label>
      </div>
    </div>
  )
}

export default ThemeSwitch
