import React, { useState } from 'react';
import { Flag, X } from 'lucide-react';

const REPORT_REASONS = [
  '부적절한 방 제목 / 욕설',
  '고의 게임 방해 / 비매너',
  '외부 링크 홍보 / 스팸',
  '기타 불쾌한 행동',
];

interface ReportModalProps {
  roomCode: string;
  roomLabel: string;
  onSubmit: (code: string, reason: string) => Promise<{ ok: boolean; banned?: boolean; message: string }>;
  onClose: () => void;
}

export const ReportModal: React.FC<ReportModalProps> = ({
  roomCode,
  roomLabel,
  onSubmit,
  onClose,
}) => {
  const [selected, setSelected] = useState(REPORT_REASONS[0]);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const handleConfirm = async () => {
    setSubmitting(true);
    const res = await onSubmit(roomCode, selected);
    setSubmitting(false);
    setResult({ ok: res.ok, message: res.message });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="clear-card"
        style={{ maxWidth: 400, textAlign: 'left' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 10,
          }}
        >
          <h3 className="font-display" style={{ margin: 0, fontSize: 24, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Flag size={18} color="#DC2626" /> 공개방 신고하기
          </h3>
          <button className="btn-ghost" style={{ padding: '4px 9px' }} onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div
          style={{
            fontSize: 15,
            color: 'var(--ink-muted)',
            marginBottom: 12,
            padding: '7px 10px',
            borderRadius: 10,
            background: 'var(--paper-soft)',
            border: '1.5px dashed rgba(74,59,50,0.3)',
          }}
        >
          대상 방: <b style={{ color: 'var(--ink)' }}>{roomLabel}</b> ({roomCode})
        </div>

        {result ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 12,
                border: '2px solid var(--ink)',
                background: result.ok ? 'var(--paper-mint)' : 'var(--paper-peach)',
                fontSize: 16,
                fontWeight: 700,
              }}
            >
              {result.message}
            </div>
            <button className="btn-primary" onClick={onClose} style={{ width: '100%' }}>
              확인
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-muted)' }}>
              신고 사유를 선택해 주세요 (서로 다른 3명 누적 시 IP 3시간 차단)
            </div>

            {REPORT_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                className={`rule-btn ${selected === r ? 'active' : ''}`}
                style={{ textAlign: 'left', padding: '8px 12px', fontSize: 16 }}
                onClick={() => setSelected(r)}
              >
                {selected === r ? '● ' : '○ '}
                {r}
              </button>
            ))}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 6 }}>
              <button className="btn-ghost" onClick={onClose}>
                취소
              </button>
              <button
                className="btn-danger"
                disabled={submitting}
                onClick={handleConfirm}
                style={{ justifyContent: 'center' }}
              >
                <Flag size={14} /> {submitting ? '전송 중...' : '신고 접수'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
