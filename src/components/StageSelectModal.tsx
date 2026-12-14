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
          }}
        >
          <div>
            <h2 className="font-display" style={{ margin: 0, fontSize: 24 }}>
              🗺️ 월드 & 스테이지 선택 (총 {STAGES.length}스테이지)
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: '#94a3b8' }}>
              클리어 {totalCleared}/{STAGES.length} · 획득 별 ⭐ {totalStars}/{STAGES.length * 3}
              {!canSelect && ' · (온라인 방에서는 호스트만 스테이지를 변경할 수 있습니다)'}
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
            background: `linear-gradient(135deg, ${worldTheme.bgGradient[0]}, ${worldTheme.bgGradient[1]})`,
            marginBottom: 14,
            border: '1px solid rgba(255,255,255,0.12)',
          }}
        >
          <div style={{ fontWeight: 900, fontSize: 15 }}>
            월드 {worldTheme.index}: {worldTheme.name}{' '}
            <span style={{ opacity: 0.7, fontSize: 12 }}>({worldTheme.englishName})</span>
          </div>
          <div style={{ fontSize: 13, color: '#e2e8f0', marginTop: 3 }}>
            {worldTheme.description}
          </div>
        </div>

        <div className="stage-grid">
          {worldStages.map(({ st, idx }) => {
            const p = progress[st.id];
            const isCurrent = idx === currentStageIdx;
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
                      fontSize: 12,
                      fontWeight: 900,
                      padding: '2px 8px',
                      borderRadius: 8,
                      background: worldTheme.badgeColor,
                      color: '#fff',
                    }}
                  >
                    {st.id}
                  </span>
                  <div style={{ display: 'flex', gap: 2 }}>
                    {[1, 2, 3].map((s) => (
                      <Star
                        key={s}
                        size={14}
                        fill={(p?.stars ?? 0) >= s ? '#FACC15' : 'none'}
                        color={(p?.stars ?? 0) >= s ? '#FACC15' : '#475569'}
                      />
                    ))}
                  </div>
                </div>

                <div style={{ fontWeight: 900, fontSize: 15, display: 'flex', alignItems: 'center', gap: 4 }}>
                  {isCurrent && <MapPin size={14} color="#FACC15" />}
                  {st.name}
                </div>
                <div style={{ fontSize: 12, color: '#94a3b8', lineHeight: 1.35 }}>
                  {st.subtitle}
                </div>

                <div
                  style={{
                    marginTop: 'auto',
                    paddingTop: 6,
                    fontSize: 11,
                    color: '#cbd5e1',
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>속도 {st.speed}</span>
                  <span>
                    {p?.cleared
                      ? `최고 ${p.bestTime?.toFixed(1)}s · 💀${p.minDeaths}`
                      : '미도전'}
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
