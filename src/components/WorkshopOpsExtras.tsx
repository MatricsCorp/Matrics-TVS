import { useState } from 'react';
import { CheckCircle2, ClipboardCheck, Clock, MessageSquare, Plus, XCircle } from 'lucide-react';
import { ErpStore } from '../store/erpStore';
import { JobCard } from '../types/erp';
import { formatINR } from '../utils/format';
import { EvidenceAttachmentBar } from './EvidenceAttachmentBar';

interface WorkshopOpsExtrasProps {
  store: ErpStore;
  jc: JobCard;
  isLocked: boolean;
}

export function WorkshopOpsExtras({ store, jc, isLocked }: WorkshopOpsExtrasProps) {
  const isReadOnly = store.currentPermissions.isReadOnly;

  // Reception condition checklist state
  const [scratches, setScratches] = useState(
    jc.receptionChecklist?.scratchesNotes || 'Minor tank scratch noted at reception'
  );
  const [helmetLeft, setHelmetLeft] = useState(jc.receptionChecklist?.helmetLeft ?? false);
  const [mirrorsOk, setMirrorsOk] = useState(jc.receptionChecklist?.mirrorsOk ?? true);
  const [toolkitPresent, setToolkitPresent] = useState(
    jc.receptionChecklist?.toolkitPresent ?? true
  );
  const [batteryCond, setBatteryCond] = useState<'Good' | 'Weak' | 'Needs Charge'>(
    jc.receptionChecklist?.batteryCondition || 'Good'
  );

  // Supplementary mid-repair estimate
  const [supDesc, setSupDesc] = useState('');
  const [supAmt, setSupAmt] = useState(850);

  // Post-service feedback & repeat complaint
  const [fbRating, setFbRating] = useState<1 | 2 | 3 | 4 | 5>(jc.customerFeedback?.rating || 5);
  const [fbComments, setFbComments] = useState(jc.customerFeedback?.comments || '');
  const [fbRepeat, setFbRepeat] = useState(jc.customerFeedback?.isRepeatComplaint ?? false);
  const [fbPrevJc, setFbPrevJc] = useState(jc.customerFeedback?.linkedPrevJobCardId || '');
  const [fbNextDate, setFbNextDate] = useState(
    jc.customerFeedback?.nextServiceDueDate ||
      new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10)
  );

  // Labour actual vs standard productivity summary
  const totalStdHrs = jc.labourLines.reduce((s, l) => s + (l.standardHours ?? l.hours), 0);
  const totalActHrs = jc.labourLines.reduce((s, l) => s + (l.actualHours ?? l.hours), 0);
  const efficiencyPct = totalActHrs > 0 ? Math.round((totalStdHrs / totalActHrs) * 100) : 100;

  return (
    <div className="space-y-4">
      {/* 1. Reception Condition Checklist + Photo Evidence */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-slate-500" />
            <h4 className="text-sm font-semibold text-slate-900">
              Reception Condition & Accessories Checklist
            </h4>
          </div>
          {jc.receptionChecklist && (
            <span className="text-xs font-mono text-emerald-700">
              Logged {jc.receptionChecklist.recordedAt} by {jc.receptionChecklist.recordedBy}
            </span>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            store.saveWorkshopReceptionChecklist(jc.id, {
              scratchesNotes: scratches,
              helmetLeft,
              mirrorsOk,
              toolkitPresent,
              batteryCondition: batteryCond,
            });
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              disabled={isReadOnly}
              value={scratches}
              onChange={(e) => setScratches(e.target.value)}
              placeholder="Visible scratches / dents at reception"
              className="sm:col-span-2 px-3 py-1.5 border border-slate-200 rounded-md"
            />
            <select
              disabled={isReadOnly}
              value={batteryCond}
              onChange={(e) => setBatteryCond(e.target.value as typeof batteryCond)}
              className="px-3 py-1.5 border border-slate-200 rounded-md bg-white"
            >
              <option value="Good">Battery: Good</option>
              <option value="Weak">Battery: Weak</option>
              <option value="Needs Charge">Battery: Needs Charge</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-slate-700">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  disabled={isReadOnly}
                  checked={helmetLeft}
                  onChange={(e) => setHelmetLeft(e.target.checked)}
                />
                Helmet Left
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  disabled={isReadOnly}
                  checked={mirrorsOk}
                  onChange={(e) => setMirrorsOk(e.target.checked)}
                />
                Mirrors Intact
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  disabled={isReadOnly}
                  checked={toolkitPresent}
                  onChange={(e) => setToolkitPresent(e.target.checked)}
                />
                Tool Kit Present
              </label>
            </div>
            {!isReadOnly && (
              <button
                type="submit"
                className="px-3 py-1.5 font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
              >
                Save Condition Sheet
              </button>
            )}
          </div>
        </form>

        <EvidenceAttachmentBar
          store={store}
          refDocId={jc.id}
          category="Reception Vehicle Photo"
          title="Vehicle Condition & Damage Photos"
        />
      </div>

      {/* 2. Supplementary Mid-Repair Estimate & Customer Consent + Actual vs Standard Labour Time */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-slate-900">
              Supplementary Additional-Work Estimates
            </h4>
            <span className="text-xs text-slate-500">Customer approval required</span>
          </div>

          <div className="space-y-2 text-xs">
            {(jc.supplementaryEstimates || []).length === 0 ? (
              <div className="text-slate-500">
                No mid-repair additional work discovered on {jc.id}.
              </div>
            ) : (
              (jc.supplementaryEstimates || []).map((se) => (
                <div
                  key={se.id}
                  className="border border-slate-200 rounded-md p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-mono text-slate-500">
                      {se.id} · {se.date} · {se.requestedBy}
                    </div>
                    <div className="font-medium text-slate-900 mt-0.5">{se.description}</div>
                    <div className="font-mono text-slate-700 mt-0.5">
                      Est: {formatINR(se.estimatedAmount)} ·{' '}
                      <span
                        className={
                          se.status === 'Approved'
                            ? 'text-emerald-700 font-semibold'
                            : se.status === 'Rejected'
                            ? 'text-red-700 font-semibold'
                            : 'text-amber-700 font-semibold'
                        }
                      >
                        {se.status}
                      </span>
                    </div>
                  </div>
                  {se.status === 'Pending Customer Approval' && !isReadOnly && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => store.decideSupplementaryEstimate(jc.id, se.id, 'Approved')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-emerald-700 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => store.decideSupplementaryEstimate(jc.id, se.id, 'Rejected')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-red-700 bg-red-50 border border-red-200 rounded hover:bg-red-100"
                      >
                        <XCircle className="w-3 h-3" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {!isLocked && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!supDesc.trim()) return;
                store.addSupplementaryEstimate(jc.id, supDesc, Number(supAmt) || 0);
                setSupDesc('');
                setSupAmt(850);
              }}
              className="pt-2 border-t border-slate-100 flex flex-wrap gap-2 text-xs"
            >
              <input
                value={supDesc}
                onChange={(e) => setSupDesc(e.target.value)}
                placeholder="Additional fault found (e.g. Rear chain sprocket worn)"
                className="flex-1 min-w-[160px] px-2.5 py-1.5 border border-slate-200 rounded-md"
              />
              <input
                type="number"
                value={supAmt}
                onChange={(e) => setSupAmt(Number(e.target.value))}
                className="w-24 px-2.5 py-1.5 border border-slate-200 rounded-md font-mono"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                Request Approval
              </button>
            </form>
          )}
        </div>

        {/* Actual Technician Time vs TVS Flat-Rate Standard Time */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-slate-500" />
              <h4 className="text-sm font-semibold text-slate-900">
                Actual vs TVS Flat-Rate Labour Time
              </h4>
            </div>
            <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
              Efficiency {efficiencyPct}% ({totalStdHrs.toFixed(1)}h std / {totalActHrs.toFixed(1)}h act)
            </span>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {jc.labourLines.length === 0 ? (
              <div className="text-slate-500">Add labour lines above to compare technician actual vs flat-rate hours.</div>
            ) : (
              jc.labourLines.map((l) => {
                const std = l.standardHours ?? l.hours;
                const act = l.actualHours ?? l.hours;
                return (
                  <div key={l.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">
                        {l.opCode} · {l.description}
                      </div>
                      <div className="text-slate-500">{l.technician}</div>
                    </div>
                    <div className="flex items-center gap-2 font-mono shrink-0">
                      <label className="text-[11px] text-slate-500">
                        Std
                        <input
                          type="number"
                          step="0.1"
                          min="0.1"
                          disabled={isReadOnly}
                          defaultValue={std}
                          onBlur={(e) =>
                            store.recordLabourActualHours(jc.id, l.id, act, Number(e.target.value) || std)
                          }
                          className="ml-1 w-14 px-1.5 py-0.5 border border-slate-200 rounded text-right"
                        />
                      </label>
                      <label className="text-[11px] text-slate-500">
                        Act
                        <input
                          type="number"
                          step="0.1"
                          min="0.1"
                          disabled={isReadOnly}
                          defaultValue={act}
                          onBlur={(e) =>
                            store.recordLabourActualHours(jc.id, l.id, Number(e.target.value) || act, std)
                          }
                          className="ml-1 w-14 px-1.5 py-0.5 border border-slate-200 rounded text-right"
                        />
                      </label>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* 3. Post-Service Feedback, Repeat-Repair Linkage & Next Service Reminder */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4 text-slate-500" />
            <h4 className="text-sm font-semibold text-slate-900">
              Post-Service Feedback, Repeat-Repair Linkage & Next Service Due
            </h4>
          </div>
          {jc.customerFeedback && (
            <span className="font-mono text-xs text-emerald-700">
              CSAT {jc.customerFeedback.rating}/5 · Next Due {jc.customerFeedback.nextServiceDueDate}
            </span>
          )}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            store.recordServiceFeedback(jc.id, {
              rating: fbRating,
              comments: fbComments,
              isRepeatComplaint: fbRepeat,
              linkedPrevJobCardId: fbPrevJc,
              nextServiceDueDate: fbNextDate,
            });
          }}
          className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs items-end"
        >
          <label className="sm:col-span-2 space-y-1">
            <span className="text-slate-600">CSAT Rating</span>
            <select
              disabled={isReadOnly}
              value={fbRating}
              onChange={(e) => setFbRating(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)}
              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white font-mono"
            >
              <option value={5}>5 / 5</option>
              <option value={4}>4 / 5</option>
              <option value={3}>3 / 5</option>
              <option value={2}>2 / 5</option>
              <option value={1}>1 / 5</option>
            </select>
          </label>
          <label className="sm:col-span-4 space-y-1">
            <span className="text-slate-600">Customer Remarks</span>
            <input
              disabled={isReadOnly}
              value={fbComments}
              onChange={(e) => setFbComments(e.target.value)}
              placeholder="Delivery experience / complaint feedback"
              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md"
            />
          </label>
          <label className="sm:col-span-2 space-y-1">
            <span className="text-slate-600">Next Service Due</span>
            <input
              type="date"
              disabled={isReadOnly}
              value={fbNextDate}
              onChange={(e) => setFbNextDate(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md font-mono"
            />
          </label>
          <div className="sm:col-span-2 space-y-1">
            <label className="inline-flex items-center gap-1.5 text-slate-700">
              <input
                type="checkbox"
                disabled={isReadOnly}
                checked={fbRepeat}
                onChange={(e) => setFbRepeat(e.target.checked)}
              />
              Repeat Fault
            </label>
            {fbRepeat && (
              <input
                disabled={isReadOnly}
                value={fbPrevJc}
                onChange={(e) => setFbPrevJc(e.target.value)}
                placeholder="Prev JC ID"
                className="w-full px-2 py-1 border border-red-200 rounded font-mono"
              />
            )}
          </div>
          {!isReadOnly && (
            <button
              type="submit"
              className="sm:col-span-2 px-3 py-1.5 font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
            >
              Save Feedback
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
