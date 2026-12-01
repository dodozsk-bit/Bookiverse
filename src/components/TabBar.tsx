import './TabBar.css';

export interface TabOption<T extends string> {
  id: T;
  label: string;
}

interface TabBarProps<T extends string> {
  tabs: TabOption<T>[];
  activeTab: T;
  onChange: (tabId: T) => void;
  ariaLabel: string;
  disabled?: boolean;
}

export function TabBar<T extends string>({
  tabs,
  activeTab,
  onChange,
  ariaLabel,
  disabled,
}: TabBarProps<T>) {
  return (
    <div className="tab-bar" role="tablist" aria-label={ariaLabel}>
      {tabs.map((tab) => {
        const isSelected = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            disabled={disabled}
            className={`tab-bar__item${
              isSelected ? ' tab-bar__item--active' : ''
            }`}
            onClick={() => onChange(tab.id)}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

