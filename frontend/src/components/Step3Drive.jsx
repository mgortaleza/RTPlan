import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Navigation,
  ExternalLink,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  MapPin,
  RefreshCw,
  Edit3,
  Calendar,
  User,
  Share2,
  Compass,
  ArrowLeft,
  ImagePlus,
  AlertCircle,
  History,
  MessageSquare,
  Mail,
  Share,
  CheckCircle2,
  Clock,
  RotateCcw,
  Shield,
  Car,
  Gauge,
  Flag,
  LocateFixed,
  Building2,
} from 'lucide-react';
import { loadFromStorage, saveToStorage } from '../utils/storage';

const AT_ORIGIN_RADIUS_METERS = 150;
const MAX_DESTINATIONS_PER_CHUNK = 9;

function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const rLat1 = toRad(lat1);
  const rLat2 = toRad(lat2);
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rLat1) * Math.cos(rLat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

function formatStopPoint(stop) {
  if (stop?.latitude != null && stop?.longitude != null) {
    return `${stop.latitude},${stop.longitude}`;
  }
  return encodeURIComponent(stop?.correctedAddress || '');
}

function buildDirectionsUrlWithOrigin(chunkStops) {
  if (!chunkStops || chunkStops.length === 0) return '';
  const origin = chunkStops[0];
  const destination = chunkStops[chunkStops.length - 1];
  let url = `https://www.google.com/maps/dir/?api=1&origin=${formatStopPoint(origin)}&destination=${formatStopPoint(destination)}`;
  if (chunkStops.length > 2) {
    const waypoints = chunkStops.slice(1, -1).map(formatStopPoint).join('%7C');
    url += `&waypoints=${waypoints}`;
  }
  url += '&travelmode=driving';
  return url;
}

function buildDirectionsFromCurrentLocationUrl(chunkStops) {
  if (!chunkStops || chunkStops.length === 0) return '';
  const destination = chunkStops[chunkStops.length - 1];
  let url = `https://www.google.com/maps/dir/?api=1&destination=${formatStopPoint(destination)}`;
  if (chunkStops.length > 1) {
    const waypoints = chunkStops.slice(0, -1).map(formatStopPoint).join('%7C');
    url += `&waypoints=${waypoints}`;
  }
  url += '&travelmode=driving';
  return url;
}

function buildNavigationLegs(stops, backendLinks, navigateToOriginFirst) {
  if (!stops || stops.length === 0) return [];

  if (!navigateToOriginFirst) {
    if (stops.length === 1) {
      return [
        {
          chunkNum: 1,
          legStartIdx: 0,
          legEndIdx: 0,
          startsFromCurrentLocation: false,
          stopCountInLeg: 1,
          googleMapsUrl:
            backendLinks?.[0]?.googleMapsUrl ||
            `https://www.google.com/maps/search/?api=1&query=${formatStopPoint(stops[0])}`,
        },
      ];
    }

    const legs = [];
    let chunkNum = 1;
    let startIndex = 0;
    while (startIndex < stops.length - 1) {
      const endIndex = Math.min(startIndex + MAX_DESTINATIONS_PER_CHUNK, stops.length - 1);
      const chunkStops = stops.slice(startIndex, endIndex + 1);
      const existingLink = backendLinks?.[chunkNum - 1]?.googleMapsUrl;
      legs.push({
        chunkNum,
        legStartIdx: startIndex,
        legEndIdx: endIndex,
        startsFromCurrentLocation: false,
        stopCountInLeg: endIndex - startIndex + 1,
        googleMapsUrl: existingLink || buildDirectionsUrlWithOrigin(chunkStops),
      });
      chunkNum += 1;
      startIndex = endIndex;
    }
    return legs;
  }

  // navigateToOriginFirst === true: Leg 1 starts from Current Map Location -> Stop #1 (Origin) as 1st stop
  if (stops.length === 1) {
    return [
      {
        chunkNum: 1,
        legStartIdx: 0,
        legEndIdx: 0,
        startsFromCurrentLocation: true,
        stopCountInLeg: 1,
        googleMapsUrl: buildDirectionsFromCurrentLocationUrl(stops),
      },
    ];
  }

  const legs = [];
  let chunkNum = 1;
  const firstEndIdx = Math.min(MAX_DESTINATIONS_PER_CHUNK - 1, stops.length - 1);
  const firstChunkStops = stops.slice(0, firstEndIdx + 1);
  legs.push({
    chunkNum: chunkNum++,
    legStartIdx: 0,
    legEndIdx: firstEndIdx,
    startsFromCurrentLocation: true,
    stopCountInLeg: firstEndIdx + 1,
    googleMapsUrl: buildDirectionsFromCurrentLocationUrl(firstChunkStops),
  });

  let startIndex = firstEndIdx;
  while (startIndex < stops.length - 1) {
    const endIndex = Math.min(startIndex + MAX_DESTINATIONS_PER_CHUNK, stops.length - 1);
    const chunkStops = stops.slice(startIndex, endIndex + 1);
    legs.push({
      chunkNum: chunkNum++,
      legStartIdx: startIndex,
      legEndIdx: endIndex,
      startsFromCurrentLocation: false,
      stopCountInLeg: endIndex - startIndex + 1,
      googleMapsUrl: buildDirectionsUrlWithOrigin(chunkStops),
    });
    startIndex = endIndex;
  }

  return legs;
}

export default function Step3Drive({
  manifest,
  onResetWorkflow,
  onBackToEdit,
  onBackToUpload,
  onOpenRecentRoutes,
}) {
  const [copied, setCopied] = useState(false);
  const [showAllStops, setShowAllStops] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // Track which legs have been opened in Google Maps
  const [openedLegs, setOpenedLegs] = useState(() => {
    return loadFromStorage('opened_legs', []);
  });

  // Track which legs have been marked as completed
  const [completedLegs, setCompletedLegs] = useState(() => {
    return loadFromStorage('completed_legs', []);
  });

  useEffect(() => {
    saveToStorage('opened_legs', openedLegs);
  }, [openedLegs]);

  useEffect(() => {
    saveToStorage('completed_legs', completedLegs);
  }, [completedLegs]);

  // Detect whether device GPS location is at the origin or away from origin
  const [navigateToOriginFirst, setNavigateToOriginFirst] = useState(true);
  const [userOverrodeOriginMode, setUserOverrodeOriginMode] = useState(false);
  const [locationStatus, setLocationStatus] = useState('checking'); // 'checking' | 'at_origin' | 'away_from_origin' | 'unavailable'
  const [distanceToOriginMiles, setDistanceToOriginMiles] = useState(null);

  const originStop = manifest?.stops?.[0] || null;

  const checkUserDistanceToOrigin = useCallback((resetOverride = false) => {
    if (!originStop || originStop.latitude == null || originStop.longitude == null) {
      setLocationStatus('unavailable');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationStatus('unavailable');
      return;
    }

    setLocationStatus('checking');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const distMeters = calculateDistanceMeters(
          pos.coords.latitude,
          pos.coords.longitude,
          Number(originStop.latitude),
          Number(originStop.longitude)
        );
        const miles = distMeters / 1609.344;
        setDistanceToOriginMiles(miles);

        if (distMeters <= AT_ORIGIN_RADIUS_METERS) {
          setLocationStatus('at_origin');
          if (resetOverride || !userOverrodeOriginMode) {
            setNavigateToOriginFirst(false);
          }
        } else {
          setLocationStatus('away_from_origin');
          if (resetOverride || !userOverrodeOriginMode) {
            setNavigateToOriginFirst(true);
          }
        }
        if (resetOverride) {
          setUserOverrodeOriginMode(false);
        }
      },
      () => {
        setLocationStatus('unavailable');
        if (resetOverride || !userOverrodeOriginMode) {
          setNavigateToOriginFirst(true);
        }
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 30000 }
    );
  }, [originStop, userOverrodeOriginMode]);

  useEffect(() => {
    setUserOverrodeOriginMode(false);
    checkUserDistanceToOrigin(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest?.manifestId]);

  const displayLegs = useMemo(
    () => buildNavigationLegs(manifest?.stops || [], manifest?.links || [], navigateToOriginFirst),
    [manifest?.stops, manifest?.links, navigateToOriginFirst]
  );

  if (!manifest) return null;

  const { manifestId, driverName, routeDate, status, stops = [] } = manifest;

  const handleOpenMaps = (chunkNum) => {
    setOpenedLegs((prev) => {
      if (!prev.includes(chunkNum)) {
        return [...prev, chunkNum];
      }
      return prev;
    });
  };

  // Toggle leg between Completed and In Progress
  const handleToggleComplete = (chunkNum) => {
    setCompletedLegs((prev) => {
      if (prev.includes(chunkNum)) {
        // Unmark complete (returns to In Progress)
        return prev.filter((c) => c !== chunkNum);
      } else {
        // Mark complete & ensure opened
        setOpenedLegs((opened) => (opened.includes(chunkNum) ? opened : [...opened, chunkNum]));
        return [...prev, chunkNum];
      }
    });
  };

  // Format shareable text message for SMS / email / clipboard
  const buildShareableText = () => {
    const lines = [
      `🚚 NetYX Route Planner - Route #${manifestId} - ${routeDate || 'Today'}`,
      `Driver: ${driverName || 'Assigned Driver'} | Total Stops: ${stops.length}`,
      '',
    ];

    displayLegs.forEach((leg) => {
      const { chunkNum, legStartIdx, legEndIdx, startsFromCurrentLocation, googleMapsUrl } = leg;
      const startAddress = startsFromCurrentLocation
        ? `Current Location → ${stops[0]?.correctedAddress || 'Origin'}`
        : stops[legStartIdx]?.correctedAddress || 'Start';
      const endAddress = stops[legEndIdx]?.correctedAddress || 'Destination';
      const isDone = completedLegs.includes(chunkNum);

      lines.push(`📍 Leg ${chunkNum} ${isDone ? '[COMPLETED]' : ''} (Stops ${legStartIdx + 1}–${legEndIdx + 1}):`);
      lines.push(`Start: ${startAddress}`);
      lines.push(`End: ${endAddress}`);
      lines.push(`Maps: ${googleMapsUrl}`);
      lines.push('');
    });

    return lines.join('\n');
  };

  // 1. Copy All Links to Clipboard
  const handleCopyAllLinks = async () => {
    const text = buildShareableText();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  // 2. Share via SMS / Native Text Messaging
  const handleShareSMS = () => {
    const text = buildShareableText();
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const separator = isIOS ? '&' : '?';
    window.location.href = `sms:${separator}body=${encodeURIComponent(text)}`;
  };

  // 3. Share via Email
  const handleShareEmail = () => {
    const text = buildShareableText();
    const subject = `NetYX Route Planner - Route #${manifestId} - ${routeDate || 'Today'}`;
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
  };

  // 4. Native OS Share Sheet (AirDrop, Messages, WhatsApp, Notes, etc.)
  const handleNativeShare = async () => {
    const text = buildShareableText();
    if (navigator.share) {
      try {
        await navigator.share({
          title: `NetYX Route Planner - Route #${manifestId}`,
          text: text,
        });
      } catch (err) {
        if (err.name !== 'AbortError') {
          handleCopyAllLinks();
        }
      }
    } else {
      handleCopyAllLinks();
    }
  };

  const hasNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div className="flex flex-col flex-1 pb-36">
      <div className="p-4 space-y-4">
        {/* Route Summary Card */}
        <div className="bg-gradient-to-br from-indigo-50/80 via-white to-slate-50 border border-indigo-200 rounded-3xl p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center shadow-xs">
                <Compass className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-indigo-700">
                  Manifest #{manifestId}
                </span>
                <h2 className="text-base font-bold text-slate-900 leading-tight">Optimized Delivery Plan</h2>
              </div>
            </div>

            <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
              {status || 'OPTIMIZED'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-100 text-center">
            <div className="bg-white rounded-xl p-2 border border-slate-200/80 shadow-2xs">
              <span className="block text-[10px] font-semibold text-slate-500">Total Stops</span>
              <span className="text-sm font-extrabold text-slate-900">{stops.length}</span>
            </div>
            <div className="bg-white rounded-xl p-2 border border-slate-200/80 shadow-2xs">
              <span className="block text-[10px] font-semibold text-slate-500">Completed</span>
              <span className="text-sm font-extrabold text-emerald-600">
                {completedLegs.length}/{displayLegs.length}
              </span>
            </div>
            <div className="bg-white rounded-xl p-2 border border-slate-200/80 shadow-2xs">
              <span className="block text-[10px] font-semibold text-slate-500">Date</span>
              <span className="text-[11px] font-bold text-slate-800 truncate block">
                {routeDate || 'Today'}
              </span>
            </div>
          </div>

          {driverName && (
            <div className="flex items-center justify-between text-xs text-slate-600 pt-1 border-t border-slate-100">
              <div className="flex items-center space-x-1.5">
                <User className="w-3.5 h-3.5 text-indigo-600" />
                <span>Driver: <strong className="text-slate-900">{driverName}</strong></span>
              </div>

              {onOpenRecentRoutes && (
                <button
                  type="button"
                  onClick={onOpenRecentRoutes}
                  className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center space-x-1"
                >
                  <History className="w-3 h-3" />
                  <span>Other Routes</span>
                </button>
              )}
            </div>
          )}

          {/* Active Route Options Badges */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-100">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-0.5">
              Options:
            </span>
            {manifest.factorInTraffic !== false ? (
              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold shadow-2xs">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Live Traffic</span>
              </span>
            ) : (
              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-semibold">
                <span>Traffic Unaware</span>
              </span>
            )}

            {manifest.avoidTolls && (
              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold shadow-2xs">
                <Shield className="w-2.5 h-2.5 text-amber-600" />
                <span>No Tolls</span>
              </span>
            )}

            {manifest.avoidHighways && (
              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold shadow-2xs">
                <Car className="w-2.5 h-2.5 text-indigo-600" />
                <span>No Highways</span>
              </span>
            )}

            {manifest.hasFinalStop && (
              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-bold shadow-2xs">
                <Flag className="w-2.5 h-2.5 text-rose-600" />
                <span>Final Stop Locked</span>
              </span>
            )}
          </div>
        </div>

        {/* Share Route Action Card (Copy, SMS, Email, Native Share) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-1.5">
              <Share2 className="w-3.5 h-3.5 text-indigo-600" />
              <span>Share Route & Links</span>
            </span>
            <span className="text-[10px] text-slate-500">
              Instant dispatch options
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {/* SMS Option */}
            <button
              type="button"
              onClick={handleShareSMS}
              className="py-2.5 px-2 rounded-xl bg-slate-50 hover:bg-indigo-50 hover:border-indigo-300 text-slate-700 hover:text-indigo-700 border border-slate-200 text-xs font-bold flex flex-col items-center justify-center space-y-1 transition-all active:scale-[0.98] shadow-2xs"
              title="Open pre-filled SMS message"
            >
              <MessageSquare className="w-4 h-4 text-emerald-600" />
              <span>Text / SMS</span>
            </button>

            {/* Email Option */}
            <button
              type="button"
              onClick={handleShareEmail}
              className="py-2.5 px-2 rounded-xl bg-slate-50 hover:bg-indigo-50 hover:border-indigo-300 text-slate-700 hover:text-indigo-700 border border-slate-200 text-xs font-bold flex flex-col items-center justify-center space-y-1 transition-all active:scale-[0.98] shadow-2xs"
              title="Open pre-filled Email message"
            >
              <Mail className="w-4 h-4 text-indigo-600" />
              <span>Email</span>
            </button>

            {/* Native Share or Copy */}
            {hasNativeShare ? (
              <button
                type="button"
                onClick={handleNativeShare}
                className="py-2.5 px-2 rounded-xl bg-slate-50 hover:bg-indigo-50 hover:border-indigo-300 text-slate-700 hover:text-indigo-700 border border-slate-200 text-xs font-bold flex flex-col items-center justify-center space-y-1 transition-all active:scale-[0.98] shadow-2xs"
                title="Open system share sheet"
              >
                <Share className="w-4 h-4 text-blue-600" />
                <span>Share...</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCopyAllLinks}
                className={`py-2.5 px-2 rounded-xl border text-xs font-bold flex flex-col items-center justify-center space-y-1 transition-all active:scale-[0.98] shadow-2xs ${
                  copied
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {copied ? <Check className="w-4 h-4 text-white" /> : <Copy className="w-4 h-4 text-slate-600" />}
                <span>{copied ? 'Copied!' : 'Copy'}</span>
              </button>
            )}
          </div>

          {/* Full Copy All Button */}
          <button
            type="button"
            onClick={handleCopyAllLinks}
            className={`w-full py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center space-x-1.5 transition-all shadow-2xs ${
              copied
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
            }`}
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-white" />
                <span>Copied All Map Links to Clipboard!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-indigo-600" />
                <span>Copy All Formatted Map Links</span>
              </>
            )}
          </button>
        </div>

        {/* Origin Location Check & Start Mode Card */}
        {stops.length > 0 && (
          <div className="bg-indigo-50/60 border border-indigo-200 rounded-2xl p-3.5 space-y-2.5 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-2 min-w-0">
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    navigateToOriginFirst
                      ? 'bg-indigo-600 text-white'
                      : 'bg-emerald-600 text-white'
                  }`}
                >
                  <LocateFixed className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <span>
                      {locationStatus === 'away_from_origin'
                        ? `${
                            distanceToOriginMiles < 0.2
                              ? `${Math.round(distanceToOriginMiles * 5280)} ft`
                              : `${distanceToOriginMiles.toFixed(1)} mi`
                          } from Origin`
                        : locationStatus === 'at_origin'
                        ? 'At Starting Origin'
                        : 'Starting Location Mode'}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-600 leading-tight truncate">
                    {navigateToOriginFirst
                      ? 'Routes from your current map location to Origin as Stop #1'
                      : 'Starts route directly from Stop #1 (Origin)'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => checkUserDistanceToOrigin(true)}
                className="p-1.5 rounded-lg bg-white border border-indigo-200 text-indigo-600 hover:bg-indigo-100 transition-colors shrink-0"
                title="Re-check GPS distance to Origin"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${locationStatus === 'checking' ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-white/80 p-1 rounded-xl border border-indigo-200/80">
              <button
                type="button"
                onClick={() => {
                  setNavigateToOriginFirst(true);
                  setUserOverrodeOriginMode(true);
                }}
                className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center space-x-1 transition-all ${
                  navigateToOriginFirst
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <LocateFixed className="w-3 h-3 shrink-0" />
                <span>Navigate to Origin 1st</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setNavigateToOriginFirst(false);
                  setUserOverrodeOriginMode(true);
                }}
                className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center space-x-1 transition-all ${
                  !navigateToOriginFirst
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Building2 className="w-3 h-3 shrink-0" />
                <span>Already at Origin</span>
              </button>
            </div>

            {navigateToOriginFirst && originStop && (
              <div className="flex items-center justify-between pt-0.5 text-[11px]">
                <span className="text-slate-500 truncate pr-2">
                  Origin: <strong className="text-slate-700">{originStop.correctedAddress}</strong>
                </span>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${formatStopPoint(originStop)}&travelmode=driving`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-700 hover:text-indigo-900 font-bold inline-flex items-center space-x-1 shrink-0"
                >
                  <span>Origin Only</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </div>
        )}

        {/* Chunked Google Maps Legs Section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center space-x-1.5">
              <Navigation className="w-3.5 h-3.5 text-indigo-600" />
              <span>Navigation Legs (9 Stops Max Each)</span>
            </h3>
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
              {completedLegs.length}/{displayLegs.length} Completed
            </span>
          </div>

          {displayLegs.map((leg, idx) => {
            const {
              chunkNum,
              legStartIdx,
              legEndIdx,
              startsFromCurrentLocation,
              stopCountInLeg,
              googleMapsUrl,
            } = leg;
            const startStop = stops[legStartIdx];
            const endStop = stops[legEndIdx];
            const isFinalLegOfRoute = legEndIdx === stops.length - 1;
            const isOpened = openedLegs.includes(chunkNum);
            const isCompleted = completedLegs.includes(chunkNum);

            return (
              <div
                key={`leg-${chunkNum}-${idx}`}
                className={`bg-white border rounded-2xl p-4 shadow-sm space-y-3 transition-all ${
                  isCompleted
                    ? 'border-emerald-300 bg-emerald-50/25 ring-1 ring-emerald-200'
                    : isOpened
                    ? 'border-amber-300 bg-amber-50/20 ring-1 ring-amber-200'
                    : 'border-slate-200'
                }`}
              >
                {/* Leg Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span
                      className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center ${
                        isCompleted
                          ? 'bg-emerald-600 text-white'
                          : isOpened
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-indigo-100 text-indigo-700'
                      }`}
                    >
                      {chunkNum}
                    </span>
                    <span className="text-sm font-bold text-slate-900">
                      {legStartIdx === legEndIdx
                        ? `Leg ${chunkNum}: Stop #${legStartIdx + 1}`
                        : `Leg ${chunkNum}: Stops ${legStartIdx + 1}–${legEndIdx + 1}`}
                    </span>
                  </div>

                  <div className="flex items-center space-x-1.5">
                    {isCompleted ? (
                      <span className="text-[10px] text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-full font-extrabold flex items-center space-x-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>Complete</span>
                      </span>
                    ) : isOpened ? (
                      <span className="text-[10px] text-amber-800 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full font-bold flex items-center space-x-1">
                        <Clock className="w-3 h-3 text-amber-600" />
                        <span>In Progress</span>
                      </span>
                    ) : null}

                    <span className="text-[11px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200 font-semibold">
                      {stopCountInLeg} {stopCountInLeg === 1 ? 'Stop' : 'Stops'}
                    </span>
                  </div>
                </div>

                {/* Start & End Points */}
                <div className="bg-slate-50/90 rounded-xl p-3 space-y-2 text-xs border border-slate-100">
                  {startsFromCurrentLocation ? (
                    <>
                      <div className="flex items-start space-x-2">
                        <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0 mt-1.5 animate-pulse" />
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] uppercase font-bold text-indigo-700 block">
                            Start (Your Map Location)
                          </span>
                          <p className="text-slate-800 text-xs font-medium truncate">
                            Current GPS Location
                          </p>
                        </div>
                      </div>

                      <div className="border-l border-dashed border-slate-300 ml-1 h-2" />

                      <div className="flex items-start space-x-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 mt-1.5" />
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] uppercase font-bold text-emerald-700 block">
                            1st Stop (Origin • Stop #1)
                          </span>
                          <p className="text-slate-800 text-xs font-medium truncate">
                            {startStop?.correctedAddress || 'Origin'}
                          </p>
                        </div>
                      </div>

                      {legEndIdx > legStartIdx && (
                        <>
                          <div className="border-l border-dashed border-slate-300 ml-1 h-2" />

                          <div className="flex items-start space-x-2">
                            <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0 mt-1.5" />
                            <div className="min-w-0 flex-1">
                              <span className="text-[10px] uppercase font-bold text-rose-700 block">
                                End (Stop #{legEndIdx + 1}
                                {isFinalLegOfRoute && manifest.hasFinalStop ? ' • Final Stop' : ''})
                              </span>
                              <p className="text-slate-800 text-xs font-medium truncate">
                                {endStop?.correctedAddress || 'Destination'}
                              </p>
                            </div>
                          </div>
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="flex items-start space-x-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 mt-1.5" />
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] uppercase font-bold text-emerald-700 block">
                            Start (Stop #{legStartIdx + 1}
                            {legStartIdx === 0 ? ' • Origin' : ''})
                          </span>
                          <p className="text-slate-800 text-xs font-medium truncate">
                            {startStop?.correctedAddress || 'Origin'}
                          </p>
                        </div>
                      </div>

                      <div className="border-l border-dashed border-slate-300 ml-1 h-2" />

                      <div className="flex items-start space-x-2">
                        <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0 mt-1.5" />
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] uppercase font-bold text-rose-700 block">
                            End (Stop #{legEndIdx + 1}
                            {isFinalLegOfRoute && manifest.hasFinalStop ? ' • Final Stop' : ''})
                          </span>
                          <p className="text-slate-800 text-xs font-medium truncate">
                            {endStop?.correctedAddress || 'Destination'}
                          </p>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Navigation and Completion Actions */}
                <div className="space-y-2 pt-1">
                  {/* Maps Button */}
                  <a
                    href={googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleOpenMaps(chunkNum)}
                    className={`w-full min-h-[46px] rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center space-x-2 shadow-sm transition-all active:scale-[0.98] ${
                      isCompleted
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                        : isOpened
                        ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/20'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20'
                    }`}
                  >
                    <Navigation className="w-4 h-4 fill-current" />
                    <span>
                      {isCompleted
                        ? 'Reopen in Google Maps'
                        : isOpened
                        ? 'Resume in Google Maps'
                        : startsFromCurrentLocation
                        ? 'Start in Google Maps (to Origin 1st)'
                        : 'Start in Google Maps'}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-70 ml-1" />
                  </a>

                  {/* Button to change In Progress to Complete */}
                  {isCompleted ? (
                    <button
                      type="button"
                      onClick={() => handleToggleComplete(chunkNum)}
                      className="w-full py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold flex items-center justify-center space-x-1.5 transition-colors"
                      title="Tap to mark this leg back to In Progress"
                    >
                      <RotateCcw className="w-3 h-3 text-emerald-600" />
                      <span>Leg Completed (Tap to Undo)</span>
                    </button>
                  ) : isOpened ? (
                    <button
                      type="button"
                      onClick={() => handleToggleComplete(chunkNum)}
                      className="w-full min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-bold text-xs flex items-center justify-center space-x-2 shadow-sm transition-all shadow-emerald-600/20"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-100" />
                      <span>Change In Progress to Complete</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleToggleComplete(chunkNum)}
                      className="w-full py-1.5 text-slate-500 hover:text-slate-800 text-[11px] font-semibold flex items-center justify-center space-x-1 transition-colors"
                    >
                      <Check className="w-3 h-3 text-slate-400" />
                      <span>Mark Complete without Maps</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Collapsible Ordered Stops List */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
          <button
            type="button"
            onClick={() => setShowAllStops((prev) => !prev)}
            className="w-full p-3.5 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
          >
            <div className="flex items-center space-x-2">
              <MapPin className="w-4 h-4 text-indigo-600" />
              <span className="text-xs font-bold text-slate-800">
                All Ordered Stops ({stops.length})
              </span>
            </div>
            {showAllStops ? (
              <ChevronUp className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            )}
          </button>

          {showAllStops && (
            <div className="p-3 pt-0 border-t border-slate-200 divide-y divide-slate-100 space-y-2">
              {stops.map((stop, idx) => (
                <div key={stop.stopId || idx} className="pt-2 first:pt-1 flex items-start space-x-2.5">
                  <div className="w-6 h-6 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {stop.optimizedSequence !== undefined ? stop.optimizedSequence + 1 : idx + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-xs font-semibold text-slate-800 leading-snug">{stop.correctedAddress}</p>
                      {idx === 0 && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                          Origin
                        </span>
                      )}
                      {idx === stops.length - 1 && stops.length > 1 && manifest.hasFinalStop && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-rose-100 text-rose-800 border border-rose-200">
                          Final Stop
                        </span>
                      )}
                    </div>
                    {stop.latitude && stop.longitude && (
                      <span className="text-[10px] text-slate-400 font-mono mt-0.5 block">
                        {Number(stop.latitude).toFixed(5)}, {Number(stop.longitude).toFixed(5)}
                      </span>
                    )}
                  </div>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.correctedAddress)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200 transition-colors"
                    title="Open stop in Google Maps"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Modal for Resetting Route */}
      {showResetConfirm && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl p-5 max-w-sm w-full space-y-4 shadow-2xl">
            <div className="flex items-start space-x-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Start New Route?</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  This will clear your current manifest and stops. Are you sure you want to start over?
                </p>
              </div>
            </div>
            <div className="flex space-x-2 pt-1">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="flex-1 min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors border border-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowResetConfirm(false);
                  onResetWorkflow();
                }}
                className="flex-1 min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors shadow-sm"
              >
                Yes, Start New
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Bottom Actions */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-white/95 backdrop-blur-lg border-t border-slate-200 z-20 max-w-md mx-auto space-y-2">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onBackToEdit}
            className="flex-1 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white font-bold text-xs flex items-center justify-center space-x-1.5 transition-all shadow-md shadow-indigo-600/20"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit Address List</span>
          </button>

          {onBackToUpload && (
            <button
              type="button"
              onClick={onBackToUpload}
              className="px-3 min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 font-bold text-xs flex items-center justify-center space-x-1 transition-colors border border-slate-200"
              title="Add more photos"
            >
              <ImagePlus className="w-3.5 h-3.5 text-indigo-600" />
              <span className="hidden min-[360px]:inline">Add Photos</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowResetConfirm(true)}
          className="w-full py-1.5 text-xs font-bold text-slate-500 hover:text-rose-600 transition-colors flex items-center justify-center space-x-1"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>New Route (Start Fresh)</span>
        </button>
      </div>
    </div>
  );
}
