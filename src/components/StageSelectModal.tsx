import React, { useState } from 'react';
import { STAGES } from '../game/stages';
import { ProgressMap } from '../game/storage';
import { WorldId } from '../game/types';
import { WORLD_ORDER, WORLD_THEMES } from '../game/worlds';
import { Star, X, MapPin } from 'lucide-react';

interface StageSelectModalProps {
  currentStageIdx: number;
  progress: ProgressMap;
  canSelect: boolean;
  onSelect: (stageIdx: number) => void;
  onClose: () => void;
}

export const StageSelectModal: React.FC<StageSelectModalProps> = ({
  currentStageIdx,
  progress,
  canSelect,
  onSelect,
  onClose,
}) => {
  const initialWorld = STAGES[currentStageIdx]?.world ?? 'forest';
  const [selectedWorld, setSelectedWorld] = useState<WorldId>(initialWorld);

  const worldTheme = WORLD_THEMES[selectedWorld];
  const worldStages = STAGES.map((st, idx) => ({ st, idx })).filter(
    ({ st }) => st.world === selectedWorld
  );

  const totalCleared = Object.values(progress).filter((p) => p.cleared).length;
  const totalStars = Object.values(progress).reduce((acc, p) => acc + (p.stars ?? 0), 0);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 14,
            gap: 10,
          }}
        >
          <div>
            <h2 className="font-display" style={{ margin: 0, fontSize: 28, color: 'var(--ink)' }}>
              🗺️ 모험 지도 수첩 (총 {STAGES.length}스테이지)
            </h2>
            <p style={{ margin: '3px 0 0', fontSize: 16, color: 'var(--ink-muted)' }}>
              클리어 {totalCleared}/{STAGES.length} · 모은 별 ⭐ {totalStars}/{STAGES.length * 3}
              {!canSelect && ' · (온라인 방에서는 방장만 변경 가능)'}
            </p>
          </div>
          <button className="btn-ghost" onClick={onClose}>
            <X size={18} /> 닫기
          </button>
        </div>

        <div className="world-tabs">
          {WORLD_ORDER.map((wid) => {
            const theme = WORLD_THEMES[wid];
            const active = wid === selectedWorld;
            const clearedInWorld = STAGES.filter(
              (s) => s.world === wid && progress[s.id]?.cleared
            ).length;
            return (
              <button
                key={wid}
                className={`world-tab ${active ? 'active' : ''}`}
                style={active ? { background: theme.badgeColor } : undefined}
                onClick={() => setSelectedWorld(wid)}
              >
                W{theme.index}. {theme.name} ({clearedInWorld}/5)
              </button>
            );
          })}
        </div>

        <div
          style={{
            padding: '10px 14px',
            borderRadius: 14,
            background: 'var(--paper-yellow)',
            marginBottom: 14,
            border: '2px dashed var(--ink)',
            color: 'var(--ink)',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 19 }}>
            🌿 월드 {worldTheme.index}: {worldTheme.name}{' '}
            <span style={{ opacity: 0.7, fontSize: 15 }}>({worldTheme.englishName})</span>
          </div>
          <div style={{ fontSize: 16, color: 'var(--ink-muted)', marginTop: 2 }}>
            {worldTheme.description}
          </div>
        </div>

        <div className="stage-grid">
          {worldStages.map(({ st, idx }) => {
            const p = progress[st.id];
            const isCurrent = idx === currentStageIdx;
            const mapCols = st.grid[0]?.length ?? 0;
            const mapRows = st.grid.length;
            return (
              <button
                key={st.id}
                className={`stage-card ${isCurrent ? 'current' : ''}`}
                disabled={!canSelect}
                onClick={() => {
                  onSelect(idx);
                  onClose();
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    width: '100%',
                  }}
                >
                  <span
                    style={{
                      fontSize: 14,
                      fontWeight: 700,
                      padding: '2px 9px',
                      borderRadius: 8,
                      background: worldTheme.badgeColor,
                      color: '#fffdf7',
                      border: '1.5px solid var(--ink)',
                    }}
                  >
                    {st.id}
                  </span>
                  <div style={{ display: 'flex', gap: 2 }}>
                    {[1, 2, 3].map((s) => (
                      <Star
                        key={s}
                        size={15}
                        fill={(p?.stars ?? 0) >= s ? '#EAB308' : 'none'}
                        color={(p?.stars ?? 0) >= s ? '#A16207' : '#B5A897'}
                      />
                    ))}
                  </div>
                </div>

                <div style={{ fontWeight: 700, fontSize: 19, display: 'flex', alignItems: 'center', gap: 4 }}>
                  {isCurrent && <MapPin size={15} color="#D97706" />}
                  {st.name}
                </div>
                <div style={{ fontSize: 15, color: 'var(--ink-muted)', lineHeight: 1.3 }}>
                  {st.subtitle}
                </div>

                <div
                  style={{
                    marginTop: 'auto',
                    paddingTop: 6,
                    fontSize: 14,
                    color: 'var(--ink-muted)',
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>크기 {mapCols}×{mapRows}</span>
                  <span>
                    {p?.cleared
                      ? `최고 ${p.bestTime?.toFixed(1)}s · 💀${p.minDeaths}`
                      : '도전 전'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
