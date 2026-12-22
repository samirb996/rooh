/**
 * Zero-dependency binary duration metadata patcher for MediaRecorder output (WebM & MP4).
 *
 * Chromium/Firefox MediaRecorder produces streaming WebM/MP4 blobs where the container
 * Duration header is missing or 0, causing social media platforms (WhatsApp, Instagram,
 * TikTok, Telegram) to display "0:00" even when the video plays for 12+ seconds.
 */

const WEBM_SEGMENT_ID = 0x18538067;
const WEBM_INFO_ID = 0x1549a966;
const WEBM_TIMECODE_SCALE_ID = 0x2ad7b1;
const WEBM_DURATION_ID = 0x4489;

function readEbmlVint(
  bytes: Uint8Array,
  offset: number,
  stripMarker: boolean
): { value: number; length: number; isUnknownSize: boolean } | null {
  if (offset >= bytes.length) return null;
  const first = bytes[offset];
  if (first === 0) return null;

  let length = 1;
  let mask = 0x80;
  while (length <= 8 && (first & mask) === 0) {
    mask >>= 1;
    length += 1;
  }
  if (length > 8 || offset + length > bytes.length) return null;

  let value = stripMarker ? first & (mask - 1) : first;
  let allOnes = (first & (mask - 1)) === mask - 1;

  for (let i = 1; i < length; i += 1) {
    const b = bytes[offset + i];
    value = value * 256 + b;
    if (b !== 0xff) allOnes = false;
  }

  return {
    value,
    length,
    isUnknownSize: stripMarker && allOnes,
  };
}

function encodeEbmlSize(size: number, fixedLength?: number): Uint8Array {
  let length = fixedLength ?? 1;
  if (!fixedLength) {
    while (length < 8 && size >= Math.pow(2, 7 * length) - 1) {
      length += 1;
    }
  }
  const out = new Uint8Array(length);
  let remaining = size;
  for (let i = length - 1; i >= 0; i -= 1) {
    out[i] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }
  out[0] |= 1 << (8 - length);
  return out;
}

function readUintBE(bytes: Uint8Array, offset: number, length: number): number {
  let val = 0;
  for (let i = 0; i < length; i += 1) {
    val = val * 256 + bytes[offset + i];
  }
  return val;
}

/**
 * Patches WebM EBML container Info.Duration (float64) with exact duration in milliseconds.
 * Safely handles both updating an existing Duration field and inserting a new one inside Info.
 */
export function patchWebmDurationBuffer(input: ArrayBuffer, durationMs: number): ArrayBuffer {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return input;
  const bytes = new Uint8Array(input);
  let pos = 0;

  // Walk top-level EBML elements to find Segment
  let segmentDataStart = -1;
  let segmentSizeOffset = -1;
  let segmentSizeLength = -1;
  let segmentSizeValue = 0;
  let segmentIsUnknown = false;

  while (pos < Math.min(bytes.length, 4096)) {
    const id = readEbmlVint(bytes, pos, false);
    if (!id) break;
    const size = readEbmlVint(bytes, pos + id.length, true);
    if (!size) break;

    const dataStart = pos + id.length + size.length;
    if (id.value === WEBM_SEGMENT_ID) {
      segmentDataStart = dataStart;
      segmentSizeOffset = pos + id.length;
      segmentSizeLength = size.length;
      segmentSizeValue = size.value;
      segmentIsUnknown = size.isUnknownSize;
      break;
    }
    if (size.isUnknownSize) break;
    pos = dataStart + size.value;
  }

  if (segmentDataStart < 0) return input;

  // Find Info element inside Segment header region
  let scan = segmentDataStart;
  const scanLimit = Math.min(bytes.length, segmentDataStart + 65536);
  let infoStart = -1;
  let infoSizeOffset = -1;
  let infoSizeLength = -1;
  let infoDataStart = -1;
  let infoDataEnd = -1;

  while (scan < scanLimit) {
    const id = readEbmlVint(bytes, scan, false);
    if (!id) break;
    const size = readEbmlVint(bytes, scan + id.length, true);
    if (!size) break;
    const dataStart = scan + id.length + size.length;

    if (id.value === WEBM_INFO_ID && !size.isUnknownSize) {
      infoStart = scan;
      infoSizeOffset = scan + id.length;
      infoSizeLength = size.length;
      infoDataStart = dataStart;
      infoDataEnd = Math.min(bytes.length, dataStart + size.value);
      break;
    }
    if (size.isUnknownSize) break;
    scan = dataStart + size.value;
  }

  if (infoStart < 0 || infoDataStart < 0 || infoDataEnd <= infoDataStart) return input;

  // Inspect children of Info: TimecodeScale and existing Duration
  let timecodeScaleNs = 1_000_000; // WebM default: 1ms per tick
  let durationDataStart = -1;
  let durationDataLength = 0;

  let child = infoDataStart;
  while (child < infoDataEnd) {
    const id = readEbmlVint(bytes, child, false);
    if (!id) break;
    const size = readEbmlVint(bytes, child + id.length, true);
    if (!size || size.isUnknownSize) break;
    const dStart = child + id.length + size.length;
    if (dStart + size.value > infoDataEnd) break;

    if (id.value === WEBM_TIMECODE_SCALE_ID && size.value >= 1 && size.value <= 8) {
      const scale = readUintBE(bytes, dStart, size.value);
      if (scale > 0) timecodeScaleNs = scale;
    } else if (id.value === WEBM_DURATION_ID) {
      durationDataStart = dStart;
      durationDataLength = size.value;
    }
    child = dStart + size.value;
  }

  const durationInUnits = (durationMs * 1_000_000) / timecodeScaleNs;

  // Case 1: Duration element already exists -> overwrite in-place (zero shift)
  if (durationDataStart >= 0 && (durationDataLength === 4 || durationDataLength === 8)) {
    const copy = new Uint8Array(bytes);
    const dv = new DataView(copy.buffer, copy.byteOffset, copy.byteLength);
    if (durationDataLength === 8) {
      dv.setFloat64(durationDataStart, durationInUnits, false);
    } else {
      dv.setFloat32(durationDataStart, durationInUnits, false);
    }
    return copy.buffer;
  }

  // Case 2: Duration missing -> insert 11-byte element [0x44, 0x89, 0x88, ...float64] inside Info
  const insertPayload = new Uint8Array(11);
  insertPayload[0] = 0x44;
  insertPayload[1] = 0x89;
  insertPayload[2] = 0x88; // VINT size = 8
  new DataView(insertPayload.buffer).setFloat64(3, durationInUnits, false);

  const oldInfoDataLen = infoDataEnd - infoDataStart;
  const newInfoDataLen = oldInfoDataLen + insertPayload.length;
  const newInfoSizeBytes = encodeEbmlSize(newInfoDataLen);
  const deltaBytes = newInfoSizeBytes.length - infoSizeLength + insertPayload.length;

  const out = new Uint8Array(bytes.length + deltaBytes);
  // Copy everything before Info's size field
  out.set(bytes.subarray(0, infoSizeOffset), 0);
  // If Segment has a known finite size, bump it by deltaBytes
  if (!segmentIsUnknown && segmentSizeOffset >= 0 && segmentSizeLength > 0) {
    const updatedSegSize = segmentSizeValue + deltaBytes;
    const maxRepresentable = Math.pow(2, 7 * segmentSizeLength) - 2;
    if (updatedSegSize <= maxRepresentable) {
      out.set(encodeEbmlSize(updatedSegSize, segmentSizeLength), segmentSizeOffset);
    }
  }
  // Write updated Info size, original Info body, new Duration element, and remainder of file
  let writePos = infoSizeOffset;
  out.set(newInfoSizeBytes, writePos);
  writePos += newInfoSizeBytes.length;
  out.set(bytes.subarray(infoDataStart, infoDataEnd), writePos);
  writePos += oldInfoDataLen;
  out.set(insertPayload, writePos);
  writePos += insertPayload.length;
  out.set(bytes.subarray(infoDataEnd), writePos);

  return out.buffer;
}

/**
 * Patches MP4 (ISOBMFF) duration fields (mvhd, tkhd, mdhd) whenever MediaRecorder left them as 0.
 * Never alters already-valid non-zero durations.
 */
export function patchMp4DurationBuffer(input: ArrayBuffer, durationMs: number): ArrayBuffer {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return input;
  const copy = new Uint8Array(input.slice(0));
  const dv = new DataView(copy.buffer);
  const durationSec = durationMs / 1000;
  let movieTimescale = 1000;

  const shouldPatchDuration = (existingUnits: number, timescale: number): boolean => {
    if (timescale <= 0) return false;
    if (existingUnits === 0) return true;
    const existingSec = existingUnits / timescale;
    // Also fix Chrome's MediaRecorder bogus 1s first-fragment duration on fMP4
    return Math.abs(existingSec - durationSec) > 1.5;
  };

  const patchBoxTree = (start: number, end: number) => {
    let offset = start;
    while (offset + 8 <= end) {
      let size = dv.getUint32(offset, false);
      const type = String.fromCharCode(
        copy[offset + 4],
        copy[offset + 5],
        copy[offset + 6],
        copy[offset + 7]
      );
      let headerSize = 8;
      if (size === 1) {
        if (offset + 16 > end) break;
        const hi = dv.getUint32(offset + 8, false);
        const lo = dv.getUint32(offset + 12, false);
        size = hi * 4294967296 + lo;
        headerSize = 16;
      } else if (size === 0) {
        size = end - offset;
      }
      if (size < headerSize || offset + size > end) break;

      const bodyStart = offset + headerSize;
      const bodyEnd = offset + size;

      if (type === 'moov' || type === 'trak' || type === 'mdia' || type === 'mvex') {
        patchBoxTree(bodyStart, bodyEnd);
      } else if (type === 'mvhd' && bodyStart + 24 <= bodyEnd) {
        const version = copy[bodyStart];
        if (version === 0 && bodyStart + 20 <= bodyEnd) {
          const ts = dv.getUint32(bodyStart + 12, false);
          const dur = dv.getUint32(bodyStart + 16, false);
          if (ts > 0) movieTimescale = ts;
          if (shouldPatchDuration(dur, movieTimescale)) {
            dv.setUint32(bodyStart + 16, Math.round(durationSec * movieTimescale), false);
          }
        } else if (version === 1 && bodyStart + 32 <= bodyEnd) {
          const ts = dv.getUint32(bodyStart + 20, false);
          const durHi = dv.getUint32(bodyStart + 24, false);
          const durLo = dv.getUint32(bodyStart + 28, false);
          if (ts > 0) movieTimescale = ts;
          const existing = durHi * 4294967296 + durLo;
          if (shouldPatchDuration(existing, movieTimescale)) {
            const total = Math.round(durationSec * movieTimescale);
            dv.setUint32(bodyStart + 24, Math.floor(total / 4294967296), false);
            dv.setUint32(bodyStart + 28, total >>> 0, false);
          }
        }
      } else if (type === 'tkhd' && bodyStart + 28 <= bodyEnd) {
        const version = copy[bodyStart];
        if (version === 0 && bodyStart + 24 <= bodyEnd) {
          const dur = dv.getUint32(bodyStart + 20, false);
          if (shouldPatchDuration(dur, movieTimescale)) {
            dv.setUint32(bodyStart + 20, Math.round(durationSec * movieTimescale), false);
          }
        } else if (version === 1 && bodyStart + 36 <= bodyEnd) {
          const durHi = dv.getUint32(bodyStart + 28, false);
          const durLo = dv.getUint32(bodyStart + 32, false);
          const existing = durHi * 4294967296 + durLo;
          if (shouldPatchDuration(existing, movieTimescale)) {
            const total = Math.round(durationSec * movieTimescale);
            dv.setUint32(bodyStart + 28, Math.floor(total / 4294967296), false);
            dv.setUint32(bodyStart + 32, total >>> 0, false);
          }
        }
      } else if (type === 'mdhd' && bodyStart + 24 <= bodyEnd) {
        const version = copy[bodyStart];
        if (version === 0 && bodyStart + 20 <= bodyEnd) {
          const ts = dv.getUint32(bodyStart + 12, false);
          const dur = dv.getUint32(bodyStart + 16, false);
          if (shouldPatchDuration(dur, ts)) {
            dv.setUint32(bodyStart + 16, Math.round(durationSec * ts), false);
          }
        } else if (version === 1 && bodyStart + 32 <= bodyEnd) {
          const ts = dv.getUint32(bodyStart + 20, false);
          const durHi = dv.getUint32(bodyStart + 24, false);
          const durLo = dv.getUint32(bodyStart + 28, false);
          const existing = durHi * 4294967296 + durLo;
          if (shouldPatchDuration(existing, ts)) {
            const total = Math.round(durationSec * ts);
            dv.setUint32(bodyStart + 24, Math.floor(total / 4294967296), false);
            dv.setUint32(bodyStart + 28, total >>> 0, false);
          }
        }
      } else if (type === 'mehd' && bodyStart + 8 <= bodyEnd) {
        const version = copy[bodyStart];
        if (version === 0 && bodyStart + 8 <= bodyEnd) {
          const dur = dv.getUint32(bodyStart + 4, false);
          if (shouldPatchDuration(dur, movieTimescale)) {
            dv.setUint32(bodyStart + 4, Math.round(durationSec * movieTimescale), false);
          }
        } else if (version === 1 && bodyStart + 12 <= bodyEnd) {
          const durHi = dv.getUint32(bodyStart + 4, false);
          const durLo = dv.getUint32(bodyStart + 8, false);
          const existing = durHi * 4294967296 + durLo;
          if (shouldPatchDuration(existing, movieTimescale)) {
            const total = Math.round(durationSec * movieTimescale);
            dv.setUint32(bodyStart + 4, Math.floor(total / 4294967296), false);
            dv.setUint32(bodyStart + 8, total >>> 0, false);
          }
        }
      }

      offset = bodyEnd;
    }
  };

  patchBoxTree(0, copy.length);
  return copy.buffer;
}

/**
 * Ensures any recorded WebM or MP4 blob has accurate duration metadata so social media
 * apps (WhatsApp, Instagram, TikTok, Telegram) never report "0:00".
 */
export async function fixVideoBlobDuration(
  blob: Blob,
  durationMs: number,
  mimeType: string
): Promise<Blob> {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return blob;
  try {
    const buffer = await blob.arrayBuffer();
    const isWebm = mimeType.includes('webm') || blob.type.includes('webm');
    const isMp4 = mimeType.includes('mp4') || blob.type.includes('mp4');
    if (isWebm) {
      const patched = patchWebmDurationBuffer(buffer, durationMs);
      return new Blob([patched], { type: mimeType || blob.type || 'video/webm' });
    }
    if (isMp4) {
      const patched = patchMp4DurationBuffer(buffer, durationMs);
      return new Blob([patched], { type: mimeType || blob.type || 'video/mp4' });
    }
    return blob;
  } catch {
    return blob;
  }
}
