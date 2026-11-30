import React, { useRef, useState } from 'react';
import {
  UploadCloud,
  ImagePlus,
  X,
  Sparkles,
  CheckCircle2,
  Loader2,
  ArrowRight,
  ListOrdered,
  Navigation,
  Trash2,
  History,
  PenLine,
  Camera,
  Images,
  Plus,
} from 'lucide-react';

export default function Step1Upload({
  files,
  setFiles,
  stops = [],
  manifest = null,
  onExtract,
  onGoToVerify,
  onGoToDrive,
  onClearStops,
  onOpenRecentRoutes,
  onStartManualEntry,
  isLoading,
}) {
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isSourceModalOpen, setIsSourceModalOpen] = useState(false);

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      const newFiles = Array.from(e.target.files);
      setFiles((prev) => [...prev, ...newFiles]);
    }
    // Always dismiss the Add Photos modal once the selection dialog returns
    setIsSourceModalOpen(false);
    // Reset input value so consecutive photo snaps trigger onChange
    if (e.target) {
      e.target.value = '';
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const newFiles = Array.from(e.dataTransfer.files).filter((file) =>
        file.type.startsWith('image/')
      );
      setFiles((prev) => [...prev, ...newFiles]);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const removeFile = (indexToRemove) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const clearAllFiles = () => {
    setFiles([]);
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';
  };

  const validStops = (stops || []).filter(
    (s) => s && s.correctedAddress && s.correctedAddress.trim().length > 0
  );
  const hasExistingStops = validStops.length > 0;

  return (
    <div className="flex flex-col flex-1 pb-28">
      {/* Hidden inputs outside any clickable area to prevent click bubbling */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileChange}
        onClick={(e) => e.stopPropagation()}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleFileChange}
        onClick={(e) => e.stopPropagation()}
      />

      <div className="p-4 space-y-4">
        {/* Existing Route / Stops Status Card if already scanned */}
        {hasExistingStops && (
          <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {validStops.length} Stop{validStops.length > 1 ? 's' : ''} Already Loaded
                  </h3>
                  <p className="text-[11px] text-emerald-800">
                    Your addresses are saved. No need to rescan!
                  </p>
                </div>
              </div>

              {onClearStops && (
                <button
                  type="button"
                  onClick={onClearStops}
                  className="text-xs text-rose-600 hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50 transition-colors"
                  title="Clear existing stops"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={onGoToVerify}
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs font-bold flex items-center justify-center space-x-2 shadow-sm transition-all"
              >
                <ListOrdered className="w-3.5 h-3.5" />
                <span>Continue to Verify & Edit ({validStops.length})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              {manifest && (
                <button
                  type="button"
                  onClick={onGoToDrive}
                  className="min-h-[42px] px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white text-xs font-bold flex items-center justify-center space-x-1.5 transition-all shadow-sm"
                >
                  <Navigation className="w-3.5 h-3.5 text-white" />
                  <span>View Route</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Intro Banner */}
        <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-start space-x-3">
            <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0 mt-0.5">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {hasExistingStops ? 'Add More Screenshots (Optional)' : 'Upload Manifest Screenshots'}
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                {hasExistingStops
                  ? 'Take photo screenshots to append additional delivery addresses to your current list, or proceed directly to verify.'
                  : 'Take photo screenshots of your delivery manifests or app tickets, or enter addresses manually below.'}
              </p>
            </div>
          </div>
        </div>

        {/* Tap/Drop Upload Area */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => setIsSourceModalOpen(true)}
          className={`relative border-2 border-dashed rounded-2xl p-5 sm:p-6 text-center cursor-pointer transition-all flex flex-col items-center justify-center min-h-[180px] ${
            isDragOver
              ? 'border-indigo-500 bg-indigo-50/50 scale-[0.99]'
              : 'border-slate-300 hover:border-indigo-400 bg-slate-50/60 hover:bg-slate-50'
          }`}
        >
          <div className="w-14 h-14 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center mb-2.5 group-hover:scale-105 transition-transform">
            <UploadCloud className="w-7 h-7" />
          </div>

          <p className="text-sm font-bold text-slate-900">
            Tap to upload screenshots or snap photo
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            Supports camera capture & multiple gallery photos
          </p>

          {/* Quick Choice Action Buttons inside Drop Zone */}
          <div className="flex gap-2 w-full max-w-xs mt-3.5" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsSourceModalOpen(false);
                cameraInputRef.current?.click();
              }}
              className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-white border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/50 text-slate-800 text-xs font-bold flex items-center justify-center space-x-1.5 shadow-2xs transition-all active:scale-[0.98]"
            >
              <Camera className="w-4 h-4 text-indigo-600" />
              <span>Camera</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsSourceModalOpen(false);
                galleryInputRef.current?.click();
              }}
              className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-white border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/50 text-slate-800 text-xs font-bold flex items-center justify-center space-x-1.5 shadow-2xs transition-all active:scale-[0.98]"
            >
              <Images className="w-4 h-4 text-emerald-600" />
              <span>Photo Library</span>
            </button>
          </div>
        </div>

        {/* Selected Images Section */}
        {files.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Selected Photos ({files.length})
              </h3>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setIsSourceModalOpen(true)}
                  className="text-xs text-indigo-600 hover:text-indigo-800 font-bold py-1 px-2.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 flex items-center space-x-1 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add More</span>
                </button>
                <button
                  type="button"
                  onClick={clearAllFiles}
                  className="text-xs text-rose-600 hover:text-rose-700 font-semibold py-1 px-2 transition-colors"
                >
                  Clear all
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {files.map((file, idx) => {
                const objectUrl = URL.createObjectURL(file);
                const sizeKb = Math.round(file.size / 1024);

                return (
                  <div
                    key={`${file.name}-${idx}`}
                    className="relative group rounded-xl overflow-hidden bg-slate-100 border border-slate-200 aspect-[4/3] flex flex-col justify-end shadow-xs"
                  >
                    <img
                      src={objectUrl}
                      alt={file.name}
                      className="absolute inset-0 w-full h-full object-cover"
                      onLoad={() => URL.revokeObjectURL(objectUrl)}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-transparent to-transparent" />

                    {/* Delete button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFile(idx);
                      }}
                      className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-white/90 hover:bg-rose-600 hover:text-white text-slate-700 flex items-center justify-center transition-colors shadow-sm z-10"
                      aria-label="Remove photo"
                    >
                      <X className="w-4 h-4" />
                    </button>

                    <div className="relative p-2 z-10">
                      <p className="text-[11px] font-semibold text-white truncate">
                        {file.name}
                      </p>
                      <p className="text-[10px] text-slate-200">{sizeKb} KB</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Action Options: Manual Entry & Recent Routes */}
        <div className="pt-2 border-t border-slate-200 space-y-2">
          {/* Manual Entry Option */}
          {onStartManualEntry && (
            <button
              type="button"
              onClick={onStartManualEntry}
              className="w-full flex items-center justify-between p-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-left transition-all group shadow-2xs"
            >
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <PenLine className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                    Enter Addresses Manually (No Photos)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Skip photo scanning and type in delivery stops directly
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-700 transition-colors" />
            </button>
          )}

          {/* Recall Recent Route Option */}
          {onOpenRecentRoutes && (
            <button
              type="button"
              onClick={onOpenRecentRoutes}
              className="w-full flex items-center justify-between p-3.5 rounded-xl bg-indigo-50/70 hover:bg-indigo-50 border border-indigo-200 text-left transition-all group shadow-2xs"
            >
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                  <History className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">
                    Recall a Recent Route
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Open a previously saved delivery manifest
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 transition-colors" />
            </button>
          )}
        </div>
      </div>

      {/* Sticky Bottom CTA */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-white/95 backdrop-blur-lg border-t border-slate-200 z-20 max-w-md mx-auto space-y-2">
        {files.length > 0 ? (
          <button
            type="button"
            disabled={isLoading}
            onClick={onExtract}
            className={`w-full min-h-[50px] rounded-2xl font-bold text-sm tracking-wide flex items-center justify-center space-x-2 transition-all shadow-md ${
              isLoading
                ? 'bg-slate-200 text-slate-500 cursor-not-allowed shadow-none'
                : 'bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white shadow-indigo-600/20'
            }`}
          >
            {isLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-white" />
                <span>Scanning with Gemini OCR...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-5 h-5 text-indigo-200" />
                <span>
                  {hasExistingStops
                    ? `Extract & Append (${files.length} Photo${files.length > 1 ? 's' : ''})`
                    : `Extract Addresses (${files.length} Photo${files.length > 1 ? 's' : ''})`}
                </span>
              </>
            )}
          </button>
        ) : hasExistingStops ? (
          <button
            type="button"
            onClick={onGoToVerify}
            className="w-full min-h-[50px] rounded-2xl font-bold text-sm tracking-wide flex items-center justify-center space-x-2 transition-all shadow-md bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white shadow-emerald-600/20"
          >
            <ListOrdered className="w-4 h-4" />
            <span>Proceed to Verify ({stops.length} Stops)</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setIsSourceModalOpen(true)}
              className="flex-1 min-h-[48px] rounded-2xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-xs flex items-center justify-center space-x-1.5 transition-colors"
            >
              <ImagePlus className="w-4 h-4" />
              <span>Select Photos</span>
            </button>

            <button
              type="button"
              onClick={onStartManualEntry}
              className="flex-1 min-h-[48px] rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center space-x-1.5 shadow-md shadow-indigo-600/20 active:scale-[0.98] transition-all"
            >
              <PenLine className="w-4 h-4" />
              <span>Manual Entry</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Photo Source Selection Sheet / Modal */}
      {isSourceModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setIsSourceModalOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4 animate-in slide-in-from-bottom-6 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-1">
              <div>
                <h3 className="text-base font-bold text-slate-900">Add Manifest Photos</h3>
                <p className="text-xs text-slate-500">Choose camera capture or photo library</p>
              </div>
              <button
                type="button"
                onClick={() => setIsSourceModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Source Options */}
            <div className="space-y-2.5">
              {/* Option 1: Take Photo via Camera */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsSourceModalOpen(false);
                  cameraInputRef.current?.click();
                }}
                className="w-full min-h-[60px] p-3.5 rounded-2xl bg-indigo-50/70 hover:bg-indigo-50 border border-indigo-200 flex items-center space-x-3.5 text-left transition-all active:scale-[0.98] shadow-2xs group"
              >
                <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform">
                  <Camera className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <div className="text-sm font-bold text-slate-900">Take Photo (Camera)</div>
                  <div className="text-[11px] text-slate-600">Snap manifest paper or screen directly with camera</div>
                </div>
              </button>

              {/* Option 2: Choose from Photo Library */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsSourceModalOpen(false);
                  galleryInputRef.current?.click();
                }}
                className="w-full min-h-[60px] p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100/80 border border-slate-200 flex items-center space-x-3.5 text-left transition-all active:scale-[0.98] shadow-2xs group"
              >
                <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform">
                  <Images className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <div className="text-sm font-bold text-slate-900">Photo Library</div>
                  <div className="text-[11px] text-slate-600">Choose multiple saved screenshots or gallery photos</div>
                </div>
              </button>
            </div>

            {/* Cancel */}
            <button
              type="button"
              onClick={() => setIsSourceModalOpen(false)}
              className="w-full min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
