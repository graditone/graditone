import { useState } from 'react';
import { useProfile } from '../services/profiles/ProfileContext';
import { MAX_PROFILE_NAME_LENGTH, profileNameIssue } from '../services/profiles/types';
import { useTranslation } from '../i18n';
import './ProfilePanel.css';

interface ProfilePanelProps {
  onClose: () => void;
  onProfileChange?: () => void;
  style?: React.CSSProperties;
}

export function ProfilePanel({ onClose, onProfileChange, style }: ProfilePanelProps) {
  const { t } = useTranslation();
  const {
    activeProfile,
    profiles,
    switchProfile,
    createProfile,
    renameProfile,
    deleteProfile,
  } = useProfile();

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  /** Why a name will not do, in the language the panel is in. */
  function nameError(name: string): string | null {
    const issue = profileNameIssue(name);
    if (issue === 'empty') return t('profile.error.empty');
    if (issue === 'too_long') {
      return t('profile.error.too_long', { max: String(MAX_PROFILE_NAME_LENGTH) });
    }
    return null;
  }

  function handleCreate() {
    const error = nameError(newName);
    if (error) {
      setCreateError(error);
      return;
    }
    try {
      createProfile(newName.trim());
    } catch (e) {
      if (e instanceof DOMException && e.name === 'QuotaExceededError') {
        setCreateError(t('profile.error.storage_full'));
      } else {
        setCreateError(e instanceof Error ? e.message : t('profile.error.create_failed'));
      }
      return;
    }
    setNewName('');
    setCreating(false);
    setCreateError(null);
    document.dispatchEvent(new CustomEvent('graditone:profile-changed'));
    onProfileChange?.();
  }

  function handleSwitch(id: string) {
    if (id === activeProfile.id) return;
    switchProfile(id);
    onClose();
    document.dispatchEvent(new CustomEvent('graditone:profile-changed'));
    onProfileChange?.();
  }

  function handleStartRename(id: string, currentName: string) {
    setEditingId(id);
    setEditName(currentName);
    setEditError(null);
  }

  function handleRename(id: string) {
    const error = nameError(editName);
    if (error) {
      setEditError(error);
      return;
    }
    renameProfile(id, editName.trim());
    setEditingId(null);
    setEditError(null);
  }

  async function handleDelete(id: string) {
    await deleteProfile(id);
    setConfirmDeleteId(null);
  }

  return (
    <div className="profile-panel" role="dialog" data-testid="profile-panel" aria-label={t('profile.panel_aria')} style={style}>
      <div className="profile-panel-header">
        <span className="profile-panel-title">{t('profile.title')}</span>
      </div>
      <ul className="profile-panel-list">
        {profiles.map(p => (
          <li
            key={p.id}
            className={`profile-panel-item ${p.id === activeProfile.id ? 'profile-panel-item--active' : ''}`}
          >
            {editingId === p.id ? (
              <div className="profile-panel-edit">
                <input
                  className="profile-panel-input"
                  value={editName}
                  onChange={e => { setEditName(e.target.value); setEditError(null); }}
                  onKeyDown={e => { if (e.key === 'Enter') handleRename(p.id); if (e.key === 'Escape') setEditingId(null); }}
                  autoFocus
                  maxLength={MAX_PROFILE_NAME_LENGTH}
                />
                <button className="profile-panel-btn-sm" onClick={() => handleRename(p.id)}>✓</button>
                <button className="profile-panel-btn-sm" onClick={() => setEditingId(null)}>✕</button>
                {editError && <span className="profile-panel-error">{editError}</span>}
              </div>
            ) : confirmDeleteId === p.id ? (
              <div className="profile-panel-confirm">
                <span>{t('profile.delete_confirm', { name: p.name })}</span>
                <button className="profile-panel-btn-sm profile-panel-btn-danger" onClick={() => handleDelete(p.id)}>{t('profile.delete')}</button>
                <button className="profile-panel-btn-sm" onClick={() => setConfirmDeleteId(null)}>{t('profile.cancel')}</button>
              </div>
            ) : (
              <>
                <button
                  className="profile-panel-name"
                  data-testid={`profile-panel-row-${p.id}`}
                  onClick={() => handleSwitch(p.id)}
                  title={p.id === activeProfile.id ? t('profile.active_title') : t('profile.switch_title', { name: p.name })}
                >
                  <span className="profile-panel-avatar">
                    {p.name.charAt(0).toUpperCase() + p.name.slice(1, 3).toLowerCase()}
                  </span>
                  <span className="profile-panel-name-text">{p.name}</span>
                  {p.id === activeProfile.id && <span className="profile-panel-active-badge">✓</span>}
                </button>
                <button
                  className="profile-panel-btn-sm"
                  onClick={() => handleStartRename(p.id, p.name)}
                  aria-label={t('profile.rename_aria', { name: p.name })}
                  title={t('profile.rename_title')}
                >✎</button>
                {profiles.length > 1 && (
                  <button
                    className="profile-panel-btn-sm profile-panel-btn-danger"
                    onClick={() => setConfirmDeleteId(p.id)}
                    aria-label={t('profile.delete_aria', { name: p.name })}
                    title={t('profile.delete_title')}
                  >🗑</button>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      {creating ? (
        <div className="profile-panel-create">
          <input
            data-testid="profile-panel-name-input"
            aria-label={t('profile.name_aria')}
            className="profile-panel-input"
            value={newName}
            onChange={e => { setNewName(e.target.value); setCreateError(null); }}
            onKeyDown={e => { if (e.key === 'Enter') handleCreate(); if (e.key === 'Escape') { setCreating(false); setCreateError(null); } }}
            placeholder={t('profile.name_placeholder')}
            autoFocus
            maxLength={MAX_PROFILE_NAME_LENGTH}
          />
          <button className="profile-panel-btn" data-testid="profile-panel-create" onClick={handleCreate}>{t('profile.create')}</button>
          <button className="profile-panel-btn" onClick={() => { setCreating(false); setCreateError(null); }}>{t('profile.cancel')}</button>
          {createError && <span className="profile-panel-error">{createError}</span>}
        </div>
      ) : (
        <button className="profile-panel-btn profile-panel-add-btn" data-testid="profile-panel-add" onClick={() => setCreating(true)}>
          {t('profile.new')}
        </button>
      )}
    </div>
  );
}
