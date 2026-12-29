import { Keyboard } from 'lucide-react';
import { COMMANDS, shortcutLabel, type ActionId, type CommandGroup } from '../lib/commands';
import { Modal } from './Modal';

interface ShortcutsModalProps {
  onClose: () => void;
}

const GROUPS: CommandGroup[] = ['文件', '编辑', '段落', '格式', '视图'];

export function ShortcutsModal({ onClose }: ShortcutsModalProps) {
  const entries = Object.entries(COMMANDS) as Array<[ActionId, (typeof COMMANDS)[ActionId]]>;
  return (
    <Modal
      title="快捷键参考"
      subtitle="沿用 Typora 的 Windows 快捷键习惯，让手指记住的位置不需要重新学习。"
      icon={<Keyboard size={19} strokeWidth={1.9} />}
      onClose={onClose}
      className="shortcuts-modal"
      wide
    >
      <div className="shortcut-note">
        <span className="shortcut-note-mark">Tip</span>
        在源代码模式下，撤销、查找等文本编辑操作由源码编辑器接管；切换回图文模式后，其余快捷键会自动恢复。
      </div>
      <div className="shortcut-columns">
        {GROUPS.map((group) => {
          const items = entries.filter(([, command]) => command.group === group && (command.shortcut || command.alt));
          return (
            <section className="shortcut-group" key={group}>
              <h3 className="shortcut-group-title">{group}</h3>
              <div className="shortcut-list">
                {items.map(([id, command]) => (
                  <div className="shortcut-row" key={id}>
                    <span className="shortcut-label">{command.label}</span>
                    <span className="shortcut-keys">
                      <kbd>{shortcutLabel(command.shortcut)}</kbd>
                      {command.alt ? (
                        <>
                          <span className="shortcut-or">或</span>
                          <kbd>{shortcutLabel(command.alt)}</kbd>
                        </>
                      ) : null}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <div className="shortcut-footer-note">
        <span>Enter</span> 新段落
        <span>Shift + Enter</span> 段内换行
        <span>Tab / Shift + Tab</span> 列表缩进
        <span>Ctrl + 点击链接</span> 打开链接
      </div>
    </Modal>
  );
}
