/**
 * ScoreSelectorPlugin.tsx — Host-provided ScoreSelector component (v4)
 * Feature 034: Practice from Score
 * Feature 045: My Scores section parity in plugin overlay
 *
 * Implements PluginScoreSelectorProps.
 * Renders a score selection overlay with:
 *  - Preloaded catalogue list (tappable entries)
 *  - "My Scores" section when userScores is non-empty (Feature 045)
 *  - "Load from file" button with <input type="file"> accepting .mxl .musicxml .xml
 *  - Loading spinner when isLoading === true
 *  - Error message when error is non-null
 *  - Cancel button (calls onCancel)
 *
 * Constitution Principle II: This component is host-owned and injected into plugins
 * via context.components.ScoreSelector. The plugin never imports host internals.
 */
import { useRef, useMemo } from 'react';
import type { PluginScoreSelectorProps } from '../../plugin-api/types';
import { useTranslation } from '../../i18n/index';
import { UserScoreList } from '../load-score/UserScoreList';
import { SavedPracticeList } from '../load-score/SavedPracticeList';
import { ScoreGroupList } from '../load-score/ScoreGroupList';
import { DifficultyTag } from '../load-score/DifficultyTag';
import { PRELOADED_CATALOG, PRELOADED_DIFFICULTY_LEVELS } from '../../data/preloadedScores';
import { useUserScores } from '../../hooks/useUserScores';
import { deleteScoreFromIndexedDB } from '../../services/storage/local-storage';
import './ScoreSelectorPlugin.css';

export function ScoreSelectorPlugin({
  catalogue,
  isLoading,
  error,
  onSelectScore,
  onLoadFile,
  onCancel,
  onSelectUserScore,
  savedPractices,
  onSelectSavedPractice,
  onDeleteSavedPractice,
  protectedPracticeIds,
  protectedPracticeMap,
  onViewSessions,
  onFreePractice,
}: PluginScoreSelectorProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { t } = useTranslation();
  const { userScores, removeUserScore } = useUserScores();

  // Exclude from the flat list any scores already rendered in a collapsible group
  const groupedIds = useMemo(
    () => new Set(PRELOADED_CATALOG.groups.flatMap((g) => g.scores.map((s) => s.id))),
    []
  );
  const ungroupedCatalogue = catalogue.filter((e) => !groupedIds.has(e.id));

  // Sort ungrouped scores by difficulty: Easy first, then Medium, then Hard
  const sortedCatalogue = useMemo(
    () =>
      [...ungroupedCatalogue].sort(
        (a, b) => (PRELOADED_DIFFICULTY_LEVELS[a.id] ?? 0) - (PRELOADED_DIFFICULTY_LEVELS[b.id] ?? 0),
      ),
    [ungroupedCatalogue],
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onLoadFile(file);
      // Reset input so the same file can be re-selected if needed
      e.target.value = '';
    }
  };

  return (
    <div
      className="score-selector-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={t('score_selector.title')}
      data-testid="score-selector-dialog"
    >
      <div className="score-selector-panel">
        {/* Header */}
        <div className="score-selector-header">
          <h2 className="score-selector-title">{t('score_selector.title')}</h2>
          <button
            className="score-selector-cancel"
            onClick={onCancel}
            aria-label={t('score_selector.cancel_aria')}
            type="button"
          >
            ✕
          </button>
        </div>

        {/* Error message */}
        {error && (
          <p className="score-selector-error" role="alert">
            ⚠️ {error}
          </p>
        )}

        {/* Loading state */}
        {isLoading ? (
          <div className="score-selector-loading" aria-live="polite" aria-busy="true">
            <span className="score-selector-spinner" aria-hidden="true" />
            {t('score_selector.loading')}
          </div>
        ) : (
          <>
            <div className="score-selector-scroll">
              <ul className="score-selector-list" role="listbox" aria-label={t('score_selector.preloaded_aria')}>
                {sortedCatalogue.map((entry) => (
                  <li key={entry.id} role="none" className="score-selector-item">
                    <button
                      type="button"
                      className="score-selector-item__btn"
                      data-testid={`score-selector-item-${entry.id}`}
                      aria-label={entry.displayName}
                      onClick={() => onSelectScore(entry.id)}
                    >
                      {entry.displayName}
                      <DifficultyTag level={PRELOADED_DIFFICULTY_LEVELS[entry.id]} />
                    </button>
                  </li>
                ))}
              </ul>

              {/* Feature 001: Scales subfolder groups — collapsible */}
              {PRELOADED_CATALOG.groups.map((group) => (
                <ScoreGroupList
                  key={group.id}
                  group={group}
                  onSelect={(score) => onSelectScore(score.id)}
                  difficultyLevels={PRELOADED_DIFFICULTY_LEVELS}
                />
              ))}

              {/* Feature 045: My Scores section */}
              {userScores.length > 0 && (
                <UserScoreList
                  scores={userScores}
                  onSelect={(score) => onSelectUserScore?.(score.id)}
                  onDelete={(id) => {
                    removeUserScore(id);
                    deleteScoreFromIndexedDB(id).catch(() => {});
                  }}
                />
              )}

              {/* Feature 056: Saved Practices section */}
              {savedPractices && savedPractices.length > 0 && onSelectSavedPractice && onDeleteSavedPractice && (
                <SavedPracticeList
                  practices={savedPractices}
                  onSelect={onSelectSavedPractice}
                  onDelete={onDeleteSavedPractice}
                  protectedPracticeIds={protectedPracticeIds}
                  protectedPracticeMap={protectedPracticeMap}
                  onViewSessions={onViewSessions}
                />
              )}
            </div>
          </>
        )}

        {/* Load from file */}
        {!isLoading && (
          <div className="score-selector-file-row">
            <button
              className="score-selector-file-btn"
              data-testid="score-selector-file-btn"
              type="button"
              onClick={() => fileInputRef.current?.click()}
            >
              {t('score_selector.load_from_file')}
            </button>
            <input
              ref={fileInputRef}
              data-testid="score-selector-file-input"
              type="file"
              accept=".mxl,.xml,.musicxml"
              style={{ display: 'none' }}
              aria-hidden="true"
              onChange={handleFileChange}
            />
          </div>
        )}

        {/* Feature 092: Free Practice button — only rendered when host passes onFreePractice */}
        {!isLoading && onFreePractice && (
          <div className="score-selector-free-row">
            <button
              className="score-selector-free-btn"
              data-testid="score-selector-free-practice"
              type="button"
              onClick={onFreePractice}
            >
              {t('score_selector.free_practice')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
