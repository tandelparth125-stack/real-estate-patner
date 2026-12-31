import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Mic,
  RefreshCw,
  Square,
  Upload,
} from 'lucide-react';
import { SAMPLE_INTAKE_PRESETS } from '../data/sampleProperties';
import { PropertyThumb } from './PropertyThumb';
import {
  type ClientPropertyType,
  type ClientPurpose,
  type ClientUrgency,
  type ExtractedLeadResult,
  type LanguageCode,
  type PropertyRecord,
  type ReminderPriority,
  PROPERTY_TYPE_LABELS,
  buildWhatsAppUrl,
  formatBudgetRange,
  formatFriendlyDate,
  formatPriceINR,
  getTodayIsoDate,
} from '../types/crm';

interface IntakeWorkspaceProps {
  properties: PropertyRecord[];
  isAuthenticated: boolean;
  onRequestSignIn: () => void;
  onSaveLead: (payload: {
    client: {
      name: string;
      phone: string;
      preferredLanguage: LanguageCode;
      propertyType: ClientPropertyType;
      location: string;
      bhk: number;
      budgetMinLakhs: number;
      budgetMaxLakhs: number;
      purpose: ClientPurpose;
      urgency: ClientUrgency;
      stage: 'new';
      rawInput: string;
      interactionSummary: string;
      notes: string;
      matchedPropertyIds: string[];
      whatsappSummaryEn: string;
      whatsappSummaryGu: string;
    };
    reminder?: {
      dueDate: string;
      dueTime: string;
      reason: string;
      priority: ReminderPriority;
    };
  }) => Promise<boolean>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read audio file.'));
    reader.readAsDataURL(blob);
  });
}

export function IntakeWorkspace({
  properties,
  isAuthenticated,
  onRequestSignIn,
  onSaveLead,
  onNotify,
}: IntakeWorkspaceProps) {
  const [transcript, setTranscript] = useState('');
  const [languageHint, setLanguageHint] = useState<'auto' | 'en' | 'gu'>('auto');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isRegeneratingWa, setIsRegeneratingWa] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Extracted editable lead state
  const [extracted, setExtracted] = useState<ExtractedLeadResult | null>(null);
  const [selectedPropertyIds, setSelectedPropertyIds] = useState<string[]>([]);
  const [matchReasonMap, setMatchReasonMap] = useState<Record<string, string>>({});
  const [waLanguage, setWaLanguage] = useState<LanguageCode>('gu');
  const [includeReminder, setIncludeReminder] = useState(true);
  const [copiedWa, setCopiedWa] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const stopTimer = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const transcribeAudioBlob = async (blob: Blob, mimeType: string) => {
    setErrorMsg('');
    setIsTranscribing(true);
    try {
      const audioBase64 = await blobToBase64(blob);
      const res = await fetch('/api/ai/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType,
          languageHint,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Voice transcription failed.');
      }
      setTranscript((prev) => (prev.trim() ? `${prev.trim()}\n${data.transcript}` : data.transcript));
      onNotify('Voice note transcribed. Ready to analyze.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to transcribe audio.';
      setErrorMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleStartRecording = async () => {
    setErrorMsg('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('Voice recording is not supported in this browser. Please upload an audio file or type the inquiry.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/mp4';

      const recorder = new MediaRecorder(stream, { mimeType: preferredMime });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const mime = recorder.mimeType || preferredMime;
        const blob = new Blob(chunksRef.current, { type: mime });
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (blob.size > 0) {
          void transcribeAudioBlob(blob, mime);
        }
      };

      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMsg('Microphone permission was denied. Please allow microphone access or upload an audio clip.');
    }
  };

  const handleStopRecording = () => {
    stopTimer();
    setIsRecording(false);
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
  };

  const handleAudioFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 14 * 1024 * 1024) {
      setErrorMsg('Please upload an audio clip smaller than 14 MB.');
      return;
    }
    await transcribeAudioBlob(file, file.type || 'audio/mp3');
  };

  const handleAnalyze = async () => {
    const trimmed = transcript.trim();
    if (trimmed.length < 5) {
      setErrorMsg('Please enter or record a client inquiry first.');
      return;
    }
    setErrorMsg('');
    setIsExtracting(true);
    setSavedFlag(false);
    try {
      const res = await fetch('/api/ai/extract-lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: trimmed,
          currentDate: getTodayIsoDate(),
          preferredLanguage: languageHint,
          properties: properties.map((p) => ({
            id: p.id,
            code: p.code,
            title: p.title,
            propertyType: p.propertyType,
            location: p.location,
            city: p.city,
            bhk: p.bhk,
            priceLakhs: p.priceLakhs,
            areaSqFt: p.areaSqFt,
            possession: p.possession,
            description: p.description,
            descriptionGu: p.descriptionGu,
            listingUrl: p.listingUrl,
            status: p.status,
            highlights: p.highlights,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to extract client details.');
      }

      const result = data as ExtractedLeadResult;
      setExtracted(result);
      const reasons: Record<string, string> = {};
      const ids: string[] = [];
      for (const m of result.matchedProperties || []) {
        if (!ids.includes(m.propertyId)) {
          ids.push(m.propertyId);
          reasons[m.propertyId] = m.reason;
        }
      }
      setSelectedPropertyIds(ids);
      setMatchReasonMap(reasons);
      setWaLanguage(result.preferredLanguage === 'gu' ? 'gu' : 'en');
      setIncludeReminder(true);
      onNotify('Client requirements extracted and properties matched.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to analyze inquiry.';
      setErrorMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setIsExtracting(false);
    }
  };

  const togglePropertySelection = (id: string) => {
    setSelectedPropertyIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 6 ? [...prev, id] : prev
    );
  };

  const handleRegenerateWhatsApp = async (targetLang?: LanguageCode) => {
    if (!extracted) return;
    const lang = targetLang || waLanguage;
    setWaLanguage(lang);
    setIsRegeneratingWa(true);
    setErrorMsg('');
    try {
      const selectedProps = properties.filter((p) => selectedPropertyIds.includes(p.id));
      const reqSummary = `${PROPERTY_TYPE_LABELS[extracted.propertyType]}${extracted.bhk > 0 ? ` · ${extracted.bhk} BHK` : ''}${extracted.location ? ` · ${extracted.location}` : ''} · ${formatBudgetRange(extracted.budgetMinLakhs, extracted.budgetMaxLakhs)}`;
      const res = await fetch('/api/ai/whatsapp-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName: extracted.clientName || 'Client',
          language: lang,
          requirementSummary: reqSummary,
          followUpDate: includeReminder ? extracted.followUpDate : '',
          customNote: extracted.notes,
          properties: selectedProps.map((p) => ({
            id: p.id,
            code: p.code,
            title: p.title,
            propertyType: p.propertyType,
            location: p.location,
            city: p.city,
            bhk: p.bhk,
            priceLakhs: p.priceLakhs,
            areaSqFt: p.areaSqFt,
            possession: p.possession,
            description: p.description,
            descriptionGu: p.descriptionGu,
            listingUrl: p.listingUrl,
            status: p.status,
            highlights: p.highlights,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not regenerate WhatsApp summary.');
      }
      setExtracted((prev) =>
        prev
          ? {
              ...prev,
              whatsappSummaryEn: lang === 'en' ? data.summary : prev.whatsappSummaryEn,
              whatsappSummaryGu: lang === 'gu' ? data.summary : prev.whatsappSummaryGu,
            }
          : prev
      );
      onNotify(`Updated ${lang === 'gu' ? 'Gujarati' : 'English'} WhatsApp summary.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to regenerate WhatsApp message.';
      setErrorMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setIsRegeneratingWa(false);
    }
  };

  const currentWaText = extracted
    ? waLanguage === 'gu'
      ? extracted.whatsappSummaryGu
      : extracted.whatsappSummaryEn
    : '';

  const handleCopyWa = async () => {
    if (!currentWaText) return;
    try {
      await navigator.clipboard.writeText(currentWaText);
      setCopiedWa(true);
      onNotify('WhatsApp summary copied to clipboard.', 'success');
      window.setTimeout(() => setCopiedWa(false), 1800);
    } catch {
      onNotify('Copy failed. Please select and copy the message manually.', 'error');
    }
  };

  const handleSave = async () => {
    if (!extracted) return;
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    setIsSaving(true);
    try {
      const minB = Math.max(0, Number(extracted.budgetMinLakhs) || 0);
      const maxB = Math.max(minB, Number(extracted.budgetMaxLakhs) || 0);
      const ok = await onSaveLead({
        client: {
          name: extracted.clientName.trim() || 'Prospective Client',
          phone: extracted.phone.trim(),
          preferredLanguage: waLanguage,
          propertyType: extracted.propertyType,
          location: extracted.location.trim(),
          bhk: Math.max(0, Math.round(Number(extracted.bhk) || 0)),
          budgetMinLakhs: minB,
          budgetMaxLakhs: maxB,
          purpose: extracted.purpose,
          urgency: extracted.urgency,
          stage: 'new',
          rawInput: transcript.trim(),
          interactionSummary: extracted.interactionSummary.trim(),
          notes: extracted.notes.trim(),
          matchedPropertyIds: selectedPropertyIds.slice(0, 10),
          whatsappSummaryEn: extracted.whatsappSummaryEn,
          whatsappSummaryGu: extracted.whatsappSummaryGu,
        },
        reminder: includeReminder
          ? {
              dueDate: extracted.followUpDate,
              dueTime: extracted.followUpTime || '11:00',
              reason: extracted.followUpReason.trim() || 'Follow up on matched properties',
              priority: extracted.followUpPriority,
            }
          : undefined,
      });
      if (ok) {
        setSavedFlag(true);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const availableCatalog = properties.filter((p) => p.status !== 'sold');
  const sortedMatches = [...availableCatalog].sort((a, b) => {
    const aSel = selectedPropertyIds.includes(a.id) ? 1 : 0;
    const bSel = selectedPropertyIds.includes(b.id) ? 1 : 0;
    if (aSel !== bSel) return bSel - aSel;
    const aRec = matchReasonMap[a.id] ? 1 : 0;
    const bRec = matchReasonMap[b.id] ? 1 : 0;
    return bRec - aRec;
  });

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
      {/* Left column: Voice / Text Capture */}
      <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Voice or Text Intake</h2>
            <p className="mt-1 text-sm text-slate-500">
              Record a call summary, upload a voice note, or paste a Gujarati or English inquiry.
            </p>
          </div>
        </div>

        {/* Language Hint Segmented Control */}
        <div className="mt-5 flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-slate-600">Input language</span>
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'auto', label: 'Auto' },
                { id: 'en', label: 'English' },
                { id: 'gu', label: 'ગુજરાતી' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLanguageHint(opt.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  languageHint === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Voice Record & Audio Upload Bar */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          {!isRecording ? (
            <button
              type="button"
              onClick={handleStartRecording}
              disabled={isTranscribing}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F5132] rounded-lg hover:bg-[#0B3D26] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              Record Voice
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStopRecording}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Stop ({formatTimer(recordingSeconds)})
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={handleAudioFileChange}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isRecording || isTranscribing}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Upload Audio
          </button>

          {isTranscribing && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F5132]" />
              Transcribing audio...
            </span>
          )}
        </div>

        {/* Transcript Textarea */}
        <div className="mt-5">
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="intake-transcript" className="text-xs font-medium text-slate-600">
              Client conversation or note
            </label>
            {transcript && (
              <button
                type="button"
                onClick={() => {
                  setTranscript('');
                  setErrorMsg('');
                }}
                className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <textarea
            id="intake-transcript"
            rows={7}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Example: Spoke with Rajesh Patel (+91 98251 44210). Needs a 3 BHK flat or row house in Vesu, Surat under ₹1.25 Cr. Wants to visit this Saturday..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#0F5132] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/15 leading-relaxed resize-y"
          />
        </div>

        {/* Sample Inquiry Presets */}
        <div className="mt-4 pt-4 border-t border-slate-100">
          <p className="text-xs text-slate-500 mb-2">Try a sample inquiry</p>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_INTAKE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setTranscript(preset.text);
                  setLanguageHint(preset.language);
                  setErrorMsg('');
                }}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
            {errorMsg}
          </div>
        )}

        <div className="mt-5 flex items-center justify-between gap-4">
          <span className="text-xs text-slate-500 tabular-nums">
            Matching against {availableCatalog.length} active listings
          </span>
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={isExtracting || isTranscribing || isRecording || transcript.trim().length < 5}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isExtracting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                Extract &amp; Match
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </section>

      {/* Right column: Extracted Requirements, Reminders, Matches & WhatsApp */}
      <section className="xl:col-span-7 space-y-6">
        {!extracted ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8">
            <h2 className="text-lg font-semibold text-slate-900 text-balance">
              Turn every inquiry into matched listings and a WhatsApp summary
            </h2>
            <p className="mt-2 text-sm text-slate-600 max-w-xl leading-relaxed">
              pr369 reads Gujarati or English call transcripts, maps exact requirements, schedules a
              follow-up date from context, matches properties from your inventory, and drafts a
              concise client-ready message.
            </p>
            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6 pt-6 border-t border-slate-100">
              <div>
                <div className="text-xs font-mono text-[#0F5132] tabular-nums">01</div>
                <h3 className="mt-1 text-sm font-semibold text-slate-900">Extract requirements</h3>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  Captures name, phone, flat / row house / bungalow / land preference, location, BHK,
                  and INR budget.
                </p>
              </div>
              <div>
                <div className="text-xs font-mono text-[#0F5132] tabular-nums">02</div>
                <h3 className="mt-1 text-sm font-semibold text-slate-900">Schedule follow-up</h3>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  Converts phrases like "this Saturday" or "next week" into real CRM reminder dates.
                </p>
              </div>
              <div>
                <div className="text-xs font-mono text-[#0F5132] tabular-nums">03</div>
                <h3 className="mt-1 text-sm font-semibold text-slate-900">Share on WhatsApp</h3>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  Drafts concise Gujarati or English shortlists with property links ready to send.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
            {/* Extracted Client Profile & Requirements */}
            <div className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Extracted Client Requirements
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Review or adjust details before saving to pr369 CRM.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="capitalize font-medium text-slate-700">{extracted.urgency} lead</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{extracted.purpose}</span>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Client name</label>
                  <input
                    type="text"
                    value={extracted.clientName}
                    onChange={(e) => setExtracted({ ...extracted, clientName: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Phone</label>
                  <input
                    type="text"
                    value={extracted.phone}
                    onChange={(e) => setExtracted({ ...extracted, phone: e.target.value })}
                    placeholder="+91 ..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Property type</label>
                  <select
                    value={extracted.propertyType}
                    onChange={(e) =>
                      setExtracted({
                        ...extracted,
                        propertyType: e.target.value as ClientPropertyType,
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F5132] focus:outline-none"
                  >
                    <option value="flat">Flat</option>
                    <option value="row_house">Row House</option>
                    <option value="bungalow">Bungalow</option>
                    <option value="land">Land</option>
                    <option value="any">Any Type</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Location</label>
                  <input
                    type="text"
                    value={extracted.location}
                    onChange={(e) => setExtracted({ ...extracted, location: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    BHK (0 for land)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={extracted.bhk}
                    onChange={(e) =>
                      setExtracted({ ...extracted, bhk: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Urgency</label>
                  <select
                    value={extracted.urgency}
                    onChange={(e) =>
                      setExtracted({ ...extracted, urgency: e.target.value as ClientUrgency })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F5132] focus:outline-none"
                  >
                    <option value="hot">Hot (Immediate)</option>
                    <option value="warm">Warm (Active)</option>
                    <option value="cold">Cold (Exploratory)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Min budget (Lakhs)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={extracted.budgetMinLakhs}
                    onChange={(e) =>
                      setExtracted({
                        ...extracted,
                        budgetMinLakhs: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Max budget (Lakhs)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={extracted.budgetMaxLakhs}
                    onChange={(e) =>
                      setExtracted({
                        ...extracted,
                        budgetMaxLakhs: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Purpose</label>
                  <select
                    value={extracted.purpose}
                    onChange={(e) =>
                      setExtracted({ ...extracted, purpose: e.target.value as ClientPurpose })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F5132] focus:outline-none"
                  >
                    <option value="buy">Buy</option>
                    <option value="invest">Invest</option>
                    <option value="rent">Rent</option>
                  </select>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="font-medium text-slate-900">
                  {formatBudgetRange(extracted.budgetMinLakhs, extracted.budgetMaxLakhs)}
                </span>
                <span aria-hidden="true">·</span>
                <span>{extracted.interactionSummary}</span>
              </div>
            </div>

            {/* Follow-up Reminder Schedule */}
            <div className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-[#0F5132]" />
                  <h3 className="text-sm font-semibold text-slate-900">Follow-up Reminder</h3>
                  <span className="text-xs text-slate-500">
                    · {formatFriendlyDate(extracted.followUpDate)}
                  </span>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeReminder}
                    onChange={(e) => setIncludeReminder(e.target.checked)}
                    className="rounded border-slate-300 text-[#0F5132] focus:ring-[#0F5132]"
                  />
                  Schedule on save
                </label>
              </div>

              {includeReminder && (
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
                    <input
                      type="date"
                      value={extracted.followUpDate}
                      onChange={(e) => setExtracted({ ...extracted, followUpDate: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-[#0F5132] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">Time</label>
                    <input
                      type="time"
                      value={extracted.followUpTime}
                      onChange={(e) => setExtracted({ ...extracted, followUpTime: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-[#0F5132] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">Priority</label>
                    <select
                      value={extracted.followUpPriority}
                      onChange={(e) =>
                        setExtracted({
                          ...extracted,
                          followUpPriority: e.target.value as ReminderPriority,
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F5132] focus:outline-none"
                    >
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </div>
                  <div className="sm:col-span-5">
                    <label className="block text-xs font-medium text-slate-600 mb-1">Reason</label>
                    <input
                      type="text"
                      value={extracted.followUpReason}
                      onChange={(e) =>
                        setExtracted({ ...extracted, followUpReason: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#0F5132] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Matched Properties */}
            <div className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Matched Properties ({selectedPropertyIds.length} selected)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Select listings to include in the client WhatsApp summary.
                  </p>
                </div>
              </div>

              {sortedMatches.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  No active properties in your database yet. Add listings under Properties to enable
                  matching.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-slate-100">
                  {sortedMatches.slice(0, 6).map((prop) => {
                    const isSelected = selectedPropertyIds.includes(prop.id);
                    const matchReason = matchReasonMap[prop.id];
                    return (
                      <div
                        key={prop.id}
                        className="py-3 flex items-start gap-3.5"
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => togglePropertySelection(prop.id)}
                          aria-label={`Select ${prop.title}`}
                          className="mt-1 rounded border-slate-300 text-[#0F5132] focus:ring-[#0F5132] cursor-pointer"
                        />
                        <PropertyThumb
                          src={prop.imageUrl}
                          alt={prop.title}
                          propertyType={prop.propertyType}
                          className="w-16 h-12 rounded-md shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {prop.title}
                            </span>
                            <span className="text-sm font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap shrink-0">
                              {formatPriceINR(prop.priceLakhs)}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                            <span>{PROPERTY_TYPE_LABELS[prop.propertyType]}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {prop.location}, {prop.city}
                            </span>
                            {prop.bhk > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">{prop.bhk} BHK</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{prop.areaSqFt} sq ft</span>
                          </div>
                          {matchReason && (
                            <p className="mt-1 text-xs text-[#0F5132]">{matchReason}</p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* WhatsApp Summary Composer */}
            <div className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">WhatsApp Client Summary</h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Concise summary with property descriptions and shareable links.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setWaLanguage('gu')}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        waLanguage === 'gu'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      ગુજરાતી
                    </button>
                    <button
                      type="button"
                      onClick={() => setWaLanguage('en')}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        waLanguage === 'en'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      English
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRegenerateWhatsApp()}
                    disabled={isRegeneratingWa}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRegeneratingWa ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>
              </div>

              <textarea
                rows={8}
                value={currentWaText}
                onChange={(e) => {
                  const val = e.target.value;
                  setExtracted((prev) =>
                    prev
                      ? {
                          ...prev,
                          whatsappSummaryGu: waLanguage === 'gu' ? val : prev.whatsappSummaryGu,
                          whatsappSummaryEn: waLanguage === 'en' ? val : prev.whatsappSummaryEn,
                        }
                      : prev
                  );
                }}
                className={`mt-4 w-full rounded-lg border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 leading-relaxed focus:bg-white focus:border-[#0F5132] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/15 resize-y ${
                  waLanguage === 'gu' ? 'font-gujarati' : ''
                }`}
              />

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleCopyWa}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedWa ? (
                      <>
                        <Check className="w-4 h-4 text-[#0F5132]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        Copy Summary
                      </>
                    )}
                  </button>

                  <a
                    href={buildWhatsAppUrl(extracted.phone, currentWaText)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F5132] rounded-lg hover:bg-[#0B3D26] transition-colors whitespace-nowrap shrink-0"
                  >
                    Share on WhatsApp
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving || savedFlag}
                  className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {savedFlag ? (
                    <>
                      <Check className="w-4 h-4" />
                      Saved to CRM
                    </>
                  ) : isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Saving...
                    </>
                  ) : isAuthenticated ? (
                    'Save Client & Reminder'
                  ) : (
                    'Sign In to Save'
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
