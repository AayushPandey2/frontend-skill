/**
 * Zero-dependency, bounded binary header and magic-byte inspector for Formforge v6.0.0-alpha.4.
 *
 * - Uses native node:fs (openSync/readSync/closeSync) bounded to <= 128 KB and Buffer only.
 * - Never performs full pixel decoding or font glyph decompression (`headerOnlyInspection: true`).
 * - Supports PNG, JPEG (including optional EXIF Orientation), WebP (VP8, VP8L, VP8X),
 *   AVIF (bounded ISOBMFF primary-item `pitm`/`ipma`/`ipco`/`ispe` resolution), WOFF2,
 *   and bounded safe classification for SVG, GIF, ICO, WOFF, TTF, OTF, MP4, WebM.
 */
import fs from "node:fs";
import path from "node:path";

export const MAX_HEADER_READ_BYTES = 131072; // 128 KB bounded read cap

export const SUPPORT_STATUS = Object.freeze({
  SUPPORTED_METADATA: "SUPPORTED_METADATA",
  PARTIALLY_SUPPORTED: "PARTIALLY_SUPPORTED",
  UNSUPPORTED_FORMAT: "UNSUPPORTED_FORMAT",
  REQUIRES_OPTIONAL_PROVIDER: "REQUIRES_OPTIONAL_PROVIDER",
});

const EXT_TO_FORMAT = Object.freeze({
  png: "png",
  jpg: "jpeg",
  jpeg: "jpeg",
  jpe: "jpeg",
  webp: "webp",
  avif: "avif",
  woff2: "woff2",
  svg: "svg",
  gif: "gif",
  ico: "ico",
  woff: "woff",
  ttf: "ttf",
  otf: "otf",
  mp4: "mp4",
  m4v: "mp4",
  webm: "webm",
});

const PNG_VALID_BIT_DEPTHS = Object.freeze({
  0: new Set([1, 2, 4, 8, 16]),
  2: new Set([8, 16]),
  3: new Set([1, 2, 4, 8]),
  4: new Set([8, 16]),
  6: new Set([8, 16]),
});

const JPEG_SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3,
  0xc5, 0xc6, 0xc7,
  0xc9, 0xca, 0xcb,
  0xcd, 0xce, 0xcf,
]);

/**
 * Normalize a file extension into a canonical format identifier (or null if unrecognized).
 * @param {string | null | undefined} filePath
 * @returns {string | null}
 */
export function extensionToFormat(filePath) {
  if (typeof filePath !== "string" || filePath.trim().length === 0) return null;
  const ext = path.extname(filePath).replace(/^\./, "").toLowerCase();
  if (!ext) return null;
  return Object.prototype.hasOwnProperty.call(EXT_TO_FORMAT, ext) ? EXT_TO_FORMAT[ext] : ext;
}

/**
 * Create a normalized inspection result structure.
 */
function makeResult(partial) {
  return {
    valid: false,
    detectedFormat: "unknown",
    declaredExtensionFormat: null,
    extensionMismatch: false,
    supportStatus: SUPPORT_STATUS.UNSUPPORTED_FORMAT,
    metadataStatus: "UNRESOLVED_METADATA",
    headerOnlyInspection: true,
    fileBytes: 0,
    bytesInspected: 0,
    width: null,
    height: null,
    animated: null,
    details: {},
    warnings: [],
    errors: [],
    limitations: [
      "Header-only binary inspection performed; full pixel decoding or font glyph verification was not run.",
    ],
    ...partial,
  };
}

/**
 * Parse a PNG header (signature + IHDR).
 * @param {Buffer} buf
 * @param {number} fileBytes
 */
function parsePng(buf, fileBytes) {
  const errors = [];
  const warnings = [];
  if (buf.length < 33) {
    errors.push({
      code: "PNG_TRUNCATED_HEADER",
      message: `PNG header truncated: expected at least 33 bytes for signature + IHDR chunk, got ${buf.length}.`,
    });
    return makeResult({
      valid: false,
      detectedFormat: "png",
      supportStatus: SUPPORT_STATUS.SUPPORTED_METADATA,
      metadataStatus: "MALFORMED",
      fileBytes,
      bytesInspected: buf.length,
      errors,
    });
  }

  const ihdrLength = buf.readUInt32BE(8);
  const ihdrType = buf.toString("ascii", 12, 16);
  if (ihdrType !== "IHDR" || ihdrLength !== 13) {
    errors.push({
      code: "PNG_INVALID_IHDR",
      message: `Invalid PNG IHDR chunk: type="${ihdrType}", length=${ihdrLength} (expected "IHDR" with length 13).`,
    });
    return makeResult({
      valid: false,
      detectedFormat: "png",
      supportStatus: SUPPORT_STATUS.SUPPORTED_METADATA,
      metadataStatus: "MALFORMED",
      fileBytes,
      bytesInspected: buf.length,
      errors,
    });
  }

  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf[24];
  const colorType = buf[25];
  const compression = buf[26];
  const filter = buf[27];
  const interlace = buf[28];

  if (width === 0 || height === 0 || width > 0x7fffffff || height > 0x7fffffff) {
    errors.push({
      code: "PNG_INVALID_DIMENSIONS",
      message: `Invalid PNG dimensions: ${width}x${height}.`,
    });
  }
  const allowedDepths = PNG_VALID_BIT_DEPTHS[colorType];
  if (!allowedDepths || !allowedDepths.has(bitDepth)) {
    errors.push({
      code: "PNG_INVALID_COLOR_BIT_DEPTH",
      message: `Invalid PNG colorType (${colorType}) / bitDepth (${bitDepth}) combination.`,
    });
  }
  if (compression !== 0 || filter !== 0 || (interlace !== 0 && interlace !== 1)) {
    errors.push({
      code: "PNG_INVALID_IHDR_FLAGS",
      message: `Invalid PNG IHDR flags: compression=${compression}, filter=${filter}, interlace=${interlace}.`,
    });
  }

  const valid = errors.length === 0;
  return makeResult({
    valid,
    detectedFormat: "png",
    supportStatus: SUPPORT_STATUS.SUPPORTED_METADATA,
    metadataStatus: valid ? "PARSED" : "MALFORMED",
    fileBytes,
    bytesInspected: buf.length,
    width: valid ? width : null,
    height: valid ? height : null,
    animated: false,
    details: {
      bitDepth,
      colorType,
      interlaced: interlace === 1,
    },
    warnings,
    errors,
  });
}

/**
 * Parse EXIF Orientation tag (0x0112) from a JPEG APP1 segment payload (after marker+length).
 * @param {Buffer} segment
 * @returns {{ parsed: boolean, orientation: number | null }}
 */
function parseExifOrientation(segment) {
  if (segment.length < 14) return { parsed: false, orientation: null };
  if (segment.toString("ascii", 0, 6) !== "Exif\x00\x00") {
    return { parsed: false, orientation: null };
  }
  const tiffStart = 6;
  const byteOrder = segment.toString("ascii", tiffStart, tiffStart + 2);
  let littleEndian;
  if (byteOrder === "II") {
    littleEndian = true;
  } else if (byteOrder === "MM") {
    littleEndian = false;
  } else {
    return { parsed: false, orientation: null };
  }

  const readU16 = (off) => (littleEndian ? segment.readUInt16LE(off) : segment.readUInt16BE(off));
  const readU32 = (off) => (littleEndian ? segment.readUInt32LE(off) : segment.readUInt32BE(off));

  if (tiffStart + 8 > segment.length) return { parsed: false, orientation: null };
  const magic = readU16(tiffStart + 2);
  if (magic !== 42) return { parsed: false, orientation: null };

  const ifd0Offset = readU32(tiffStart + 4);
  const ifd0Pos = tiffStart + ifd0Offset;
  if (ifd0Offset < 8 || ifd0Pos + 2 > segment.length) {
    return { parsed: false, orientation: null };
  }

  const entryCount = readU16(ifd0Pos);
  let pos = ifd0Pos + 2;
  for (let i = 0; i < entryCount; i += 1) {
    if (pos + 12 > segment.length) break;
    const tag = readU16(pos);
    const type = readU16(pos + 2);
    const count = readU32(pos + 4);
    if (tag === 0x0112 && type === 3 && count === 1) {
      const value = readU16(pos + 8);
      if (value >= 1 && value <= 8) {
        return { parsed: true, orientation: value };
      }
      return { parsed: false, orientation: null };
    }
    pos += 12;
  }
  return { parsed: false, orientation: null };
}

/**
 * Parse a JPEG header via bounded marker traversal.
 * @param {Buffer} buf
 * @param {number} fileBytes
 */
function parseJpeg(buf, fileBytes) {
  const errors = [];
  const warnings = [];
  const limitations = [
    "Header-only JPEG marker traversal performed; full scan/pixel decoding was not run.",
  ];

  if (buf.length < 4) {
    errors.push({
      code: "JPEG_TRUNCATED_HEADER",
      message: `JPEG file truncated after SOI marker (${buf.length} bytes).`,
    });
    return makeResult({
      valid: false,
      detectedFormat: "jpeg",
      supportStatus: SUPPORT_STATUS.SUPPORTED_METADATA,
      metadataStatus: "MALFORMED",
      fileBytes,
      bytesInspected: buf.length,
      errors,
      limitations,
    });
  }

  let offset = 2;
  let width = null;
  let height = null;
  let precision = null;
  let sofMarker = null;
  let orientation = null;
  let orientationParsed = false;
  let hitReadCap = false;

  while (offset < buf.length) {
    // Expect 0xFF prefix
    if (buf[offset] !== 0xff) {
      errors.push({
        code: "JPEG_INVALID_MARKER_PREFIX",
        message: `Expected JPEG marker 0xFF at offset ${offset}, found 0x${buf[offset].toString(16)}.`,
      });
      break;
    }

    // Skip fill 0xFF bytes
    while (offset < buf.length && buf[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= buf.length) {
      if (fileBytes > buf.length) {
        hitReadCap = true;
      } else {
        errors.push({
          code: "JPEG_TRUNCATED_MARKER",
          message: "JPEG ended immediately after 0xFF marker prefix.",
        });
      }
      break;
    }

    const marker = buf[offset];
    offset += 1;

    if (marker === 0x00) {
      errors.push({
        code: "JPEG_MALFORMED_STUFFED_BYTE",
        message: `Unexpected stuffed 0xFF00 sequence in JPEG header at offset ${offset - 1}.`,
      });
      break;
    }

    // Standalone markers without length field
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) {
      // EOI or SOS reached before SOF
      break;
    }

    if (offset + 2 > buf.length) {
      if (fileBytes > buf.length) {
        hitReadCap = true;
      } else {
        errors.push({
          code: "JPEG_TRUNCATED_SEGMENT_LENGTH",
          message: `Truncated JPEG segment length for marker 0xFF${marker.toString(16).toUpperCase()}.`,
        });
      }
      break;
    }

    const segLength = buf.readUInt16BE(offset);
    if (segLength < 2) {
      errors.push({
        code: "JPEG_INVALID_SEGMENT_LENGTH",
        message: `Invalid JPEG segment length ${segLength} (< 2) for marker 0xFF${marker.toString(16).toUpperCase()}.`,
      });
      break;
    }

    const segEnd = offset + segLength;
    if (segEnd > buf.length) {
      if (fileBytes > buf.length) {
        hitReadCap = true;
      } else {
        errors.push({
          code: "JPEG_TRUNCATED_SEGMENT",
          message: `JPEG segment 0xFF${marker.toString(16).toUpperCase()} declares length ${segLength}, exceeding file length ${fileBytes}.`,
        });
      }
      break;
    }

    if (marker === 0xe1 && !orientationParsed) {
      const exif = parseExifOrientation(buf.subarray(offset + 2, segEnd));
      if (exif.parsed) {
        orientationParsed = true;
        orientation = exif.orientation;
      }
    }

    if (JPEG_SOF_MARKERS.has(marker)) {
      if (segLength < 7) {
        errors.push({
          code: "JPEG_TRUNCATED_SOF",
          message: `JPEG SOF segment length ${segLength} is too short to contain dimensions.`,
        });
        break;
      }
      precision = buf[offset + 2];
      height = buf.readUInt16BE(offset + 3);
      width = buf.readUInt16BE(offset + 5);
      sofMarker = `0xFF${marker.toString(16).toUpperCase()}`;
      if (width === 0 || height === 0) {
        errors.push({
          code: "JPEG_INVALID_DIMENSIONS",
          message: `Invalid JPEG dimensions in ${sofMarker}: ${width}x${height}.`,
        });
      }
      break;
    }

    offset = segEnd;
  }

  if (!orientationParsed) {
    limitations.push("EXIF orientation was absent or not parsed; dimensions reflect stored SOF pixels.");
  }

  if (errors.length === 0 && width !== null && height !== null) {
    const swaps = orientation !== null && orientation >= 5 && orientation <= 8;
    return makeResult({
      valid: true,
      detectedFormat: "jpeg",
      supportStatus: SUPPORT_STATUS.SUPPORTED_METADATA,
      metadataStatus: "PARSED",
      fileBytes,
      bytesInspected: buf.length,
      width,
      height,
      animated: false,
      details: {
        sofMarker,
        precision,
        orientation,
        orientationParsed,
        orientationSwapsDimensions: swaps,
        effectiveWidth: swaps ? height : width,
        effectiveHeight: swaps ? width : height,
      },
      warnings,
      errors,
      limitations,
    });
  }

  if (errors.length === 0 && (hitReadCap || (fileBytes > buf.length && offset >= buf.length))) {
    limitations.push(`JPEG SOF marker was not found within bounded ${buf.length}-byte header read.`);
    return makeResult({
      valid: true,
      detectedFormat: "jpeg",
      supportStatus: SUPPORT_STATUS.PARTIALLY_SUPPORTED,
      metadataStatus: "UNRESOLVED_METADATA",
      fileBytes,
      bytesInspected: buf.length,
      details: {
        orientation,
        orientationParsed,
      },
      warnings,
      errors,
      limitations,
    });
  }

  if (errors.length === 0) {
    errors.push({
      code: "JPEG_MISSING_SOF",
      message: "No JPEG SOF frame header found before end of headers/file.",
    });
  }

  return makeResult({
    valid: false,
    detectedFormat: "jpeg",
    supportStatus: SUPPORT_STATUS.SUPPORTED_METADATA,
    metadataStatus: "MALFORMED",
    fileBytes,
    bytesInspected: buf.length,
    details: {
      orientation,
      orientationParsed,
    },
    warnings,
    errors,
    limitations,
  });
}

/**
 * Parse a WebP header (VP8, VP8L, VP8X).
 * @param {Buffer} buf
 * @param {number} fileBytes
 */
function parseWebp(buf, fileBytes) {
  const errors = [];
  const warnings = [];
  if (buf.length < 20) {
    errors.push({
      code: "WEBP_TRUNCATED_HEADER",
      message: `WebP header truncated: expected at least 20 bytes, got ${buf.length}.`,
    });
    return makeResult({
      valid: false,
      detectedFormat: "webp",
      supportStatus: SUPPORT_STATUS.SUPPORTED_METADATA,
      metadataStatus: "MALFORMED",
      fileBytes,
      bytesInspected: buf.length,
      errors,
    });
  }

  const riffSize = buf.readUInt32LE(4);
  if (riffSize < 12 || riffSize + 8 > fileBytes) {
    errors.push({
      code: "WEBP_INVALID_RIFF_SIZE",
      message: `WebP RIFF size (${riffSize}) is inconsistent with actual file size (${fileBytes} bytes).`,
    });
    return makeResult({
      valid: false,
      detectedFormat: "webp",
      supportStatus: SUPPORT_STATUS.SUPPORTED_METADATA,
      metadataStatus: "MALFORMED",
      fileBytes,
      bytesInspected: buf.length,
      errors,
    });
  }

  const chunkFourCC = buf.toString("ascii", 12, 16);
  const chunkSize = buf.readUInt32LE(16);

  if (chunkFourCC === "VP8 ") {
    if (buf.length < 30 || chunkSize < 10) {
      errors.push({
        code: "WEBP_TRUNCATED_VP8",
        message: "WebP VP8 chunk is truncated.",
      });
    } else {
      const frameTag0 = buf[20];
      const isKeyframe = (frameTag0 & 0x01) === 0;
      const validStartCode = buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a;
      if (!isKeyframe || !validStartCode) {
        errors.push({
          code: "WEBP_INVALID_VP8_KEYFRAME",
          message: "WebP VP8 chunk does not contain a valid keyframe start code (0x9D 0x01 0x2A).",
        });
      } else {
        const width = buf.readUInt16LE(26) & 0x3fff;
        const height = buf.readUInt16LE(28) & 0x3fff;
        if (width === 0 || height === 0) {
          errors.push({
            code: "WEBP_INVALID_DIMENSIONS",
            message: `Invalid WebP VP8 dimensions: ${width}x${height}.`,
          });
        } else {
          return makeResult({
            valid: true,
            detectedFormat: "webp",
            supportStatus: SUPPORT_STATUS.SUPPORTED_METADATA,
            metadataStatus: "PARSED",
            fileBytes,
            bytesInspected: buf.length,
            width,
            height,
            animated: false,
            details: { variant: "VP8", lossless: false, hasAlpha: false },
            warnings,
            errors,
          });
        }
      }
    }
  } else if (chunkFourCC === "VP8L") {
    if (buf.length < 25 || chunkSize < 5) {
      errors.push({
        code: "WEBP_TRUNCATED_VP8L",
        message: "WebP VP8L chunk is truncated.",
      });
    } else if (buf[20] !== 0x2f) {
      errors.push({
        code: "WEBP_INVALID_VP8L_SIGNATURE",
        message: `Invalid WebP VP8L signature byte 0x${buf[20].toString(16)} (expected 0x2f).`,
      });
    } else {
      const bits = buf.readUInt32LE(21);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      const hasAlpha = Boolean((bits >> 28) & 0x01);
      return makeResult({
        valid: true,
        detectedFormat: "webp",
        supportStatus: SUPPORT_STATUS.SUPPORTED_METADATA,
        metadataStatus: "PARSED",
        fileBytes,
        bytesInspected: buf.length,
        width,
        height,
        animated: false,
        details: { variant: "VP8L", lossless: true, hasAlpha },
        warnings,
        errors,
      });
    }
  } else if (chunkFourCC === "VP8X") {
    if (buf.length < 30 || chunkSize < 10) {
      errors.push({
        code: "WEBP_TRUNCATED_VP8X",
        message: "WebP VP8X chunk is truncated.",
      });
    } else {
      const flags = buf[20];
      const animated = Boolean(flags & 0x02);
      const hasXmp = Boolean(flags & 0x04);
      const hasExif = Boolean(flags & 0x08);
      const hasAlpha = Boolean(flags & 0x10);
      const hasIcc = Boolean(flags & 0x20);
      const width = (buf[24] | (buf[25] << 8) | (buf[26] << 16)) + 1;
      const height = (buf[27] | (buf[28] << 8) | (buf[29] << 16)) + 1;
      return makeResult({
        valid: true,
        detectedFormat: "webp",
        supportStatus: SUPPORT_STATUS.SUPPORTED_METADATA,
        metadataStatus: "PARSED",
        fileBytes,
        bytesInspected: buf.length,
        width,
        height,
        animated,
        details: { variant: "VP8X", hasAlpha, hasIcc, hasExif, hasXmp },
        warnings,
        errors,
      });
    }
  } else {
    return makeResult({
      valid: true,
      detectedFormat: "webp",
      supportStatus: SUPPORT_STATUS.PARTIALLY_SUPPORTED,
      metadataStatus: "UNRESOLVED_METADATA",
      fileBytes,
      bytesInspected: buf.length,
      details: { variant: chunkFourCC },
      warnings: [`Unrecognized WebP leading chunk "${chunkFourCC}"; dimensions unresolved.`],
    });
  }

  return makeResult({
    valid: false,
    detectedFormat: "webp",
    supportStatus: SUPPORT_STATUS.SUPPORTED_METADATA,
    metadataStatus: "MALFORMED",
    fileBytes,
    bytesInspected: buf.length,
    errors,
    warnings,
  });
}

/**
 * Safely read an ISOBMFF box header within [offset, containerEnd).
 * @param {Buffer} buf
 * @param {number} offset
 * @param {number} containerEnd
 */
function readIsoBox(buf, offset, containerEnd) {
  if (offset + 8 > containerEnd) {
    return { error: "ISO_BOX_TRUNCATED_HEADER" };
  }
  const size32 = buf.readUInt32BE(offset);
  const type = buf.toString("ascii", offset + 4, offset + 8);
  let headerSize = 8;
  let size = size32;

  if (size32 === 1) {
    if (offset + 16 > containerEnd) {
      return { error: "ISO_BOX_TRUNCATED_EXTENDED_SIZE" };
    }
    const bigSize = buf.readBigUInt64BE(offset + 8);
    if (bigSize > BigInt(Number.MAX_SAFE_INTEGER)) {
      return { error: "ISO_BOX_SIZE_OVERFLOW" };
    }
    size = Number(bigSize);
    headerSize = 16;
  } else if (size32 === 0) {
    size = containerEnd - offset;
  }

  if (size < headerSize) {
    return { error: "ISO_BOX_INVALID_SIZE" };
  }

  const end = offset + size;
  return {
    type,
    offset,
    headerSize,
    dataStart: offset + headerSize,
    end,
    size,
    truncatedByBuffer: end > containerEnd,
  };
}

/**
 * Parse AVIF container using bounded ISOBMFF box traversal.
 * Resolves primary item dimensions via `pitm` + `ipma` + `ipco`/`ispe`
 * without assuming the first `ispe` box belongs to the primary item.
 *
 * @param {Buffer} buf
 * @param {number} fileBytes
 * @param {{ majorBrand: string, compatibleBrands: string[] }} ftypInfo
 */
function parseAvif(buf, fileBytes, ftypInfo) {
  const errors = [];
  const warnings = [];
  const limitations = [
    "Header-only bounded ISOBMFF inspection performed; full AV1 bitstream decoding was not run.",
  ];
  const animated = ftypInfo.majorBrand === "avis" || ftypInfo.compatibleBrands.includes("avis");

  let primaryItemId = null;
  /** @type {Map<number, { width: number, height: number }>} 1-based ipco property index -> ispe */
  const ispeByPropIndex = new Map();
  /** @type {Map<number, number[]>} itemId -> 1-based property indices */
  const itemPropAssociations = new Map();
  let foundMeta = false;
  let hitReadCap = false;

  let pos = 0;
  let boxGuard = 0;
  while (pos < buf.length && boxGuard < 128) {
    boxGuard += 1;
    const box = readIsoBox(buf, pos, buf.length);
    if (box.error) {
      if (fileBytes > buf.length && box.error.includes("TRUNCATED")) {
        hitReadCap = true;
      } else {
        errors.push({ code: box.error, message: `Malformed ISOBMFF box at offset ${pos}: ${box.error}.` });
      }
      break;
    }

    if (box.truncatedByBuffer) {
      if (box.end > fileBytes) {
        errors.push({
          code: "AVIF_BOX_EXCEEDS_FILE",
          message: `ISOBMFF box "${box.type}" declares end ${box.end} exceeding file size ${fileBytes}.`,
        });
        break;
      }
      hitReadCap = true;
      // Still inspect `meta` partially only if we have its full bounds; otherwise stop
      break;
    }

    if (box.type === "meta") {
      foundMeta = true;
      // meta is a FullBox (4 bytes version + flags)
      if (box.dataStart + 4 > box.end) {
        errors.push({ code: "AVIF_TRUNCATED_META", message: "AVIF meta box is truncated." });
        break;
      }
      let metaPos = box.dataStart + 4;
      let metaGuard = 0;
      while (metaPos < box.end && metaGuard < 128) {
        metaGuard += 1;
        const child = readIsoBox(buf, metaPos, box.end);
        if (child.error || child.truncatedByBuffer) {
          errors.push({
            code: child.error || "AVIF_TRUNCATED_META_CHILD",
            message: `Malformed child box inside AVIF meta at offset ${metaPos}.`,
          });
          break;
        }

        if (child.type === "pitm") {
          if (child.dataStart + 4 > child.end) {
            errors.push({ code: "AVIF_TRUNCATED_PITM", message: "AVIF pitm box is truncated." });
          } else {
            const version = buf[child.dataStart];
            if (version === 0 && child.dataStart + 6 <= child.end) {
              primaryItemId = buf.readUInt16BE(child.dataStart + 4);
            } else if (version >= 1 && child.dataStart + 8 <= child.end) {
              primaryItemId = buf.readUInt32BE(child.dataStart + 4);
            } else {
              errors.push({ code: "AVIF_TRUNCATED_PITM", message: "AVIF pitm item ID is truncated." });
            }
          }
        } else if (child.type === "iprp") {
          let iprpPos = child.dataStart;
          let iprpGuard = 0;
          while (iprpPos < child.end && iprpGuard < 64) {
            iprpGuard += 1;
            const iprpChild = readIsoBox(buf, iprpPos, child.end);
            if (iprpChild.error || iprpChild.truncatedByBuffer) {
              errors.push({
                code: iprpChild.error || "AVIF_TRUNCATED_IPRP_CHILD",
                message: `Malformed box inside AVIF iprp at offset ${iprpPos}.`,
              });
              break;
            }

            if (iprpChild.type === "ipco") {
              let ipcoPos = iprpChild.dataStart;
              let propIndex = 0;
              while (ipcoPos < iprpChild.end && propIndex < 256) {
                const propBox = readIsoBox(buf, ipcoPos, iprpChild.end);
                if (propBox.error || propBox.truncatedByBuffer) {
                  errors.push({
                    code: propBox.error || "AVIF_TRUNCATED_IPCO_CHILD",
                    message: `Malformed property box inside AVIF ipco at offset ${ipcoPos}.`,
                  });
                  break;
                }
                propIndex += 1; // 1-based property index per ISO/IEC 23008-12
                if (propBox.type === "ispe") {
                  if (propBox.dataStart + 12 > propBox.end) {
                    errors.push({
                      code: "AVIF_TRUNCATED_ISPE",
                      message: `AVIF ispe box at property index ${propIndex} is truncated.`,
                    });
                  } else {
                    const w = buf.readUInt32BE(propBox.dataStart + 4);
                    const h = buf.readUInt32BE(propBox.dataStart + 8);
                    ispeByPropIndex.set(propIndex, { width: w, height: h });
                  }
                }
                ipcoPos = propBox.end;
              }
            } else if (iprpChild.type === "ipma") {
              if (iprpChild.dataStart + 8 > iprpChild.end) {
                errors.push({ code: "AVIF_TRUNCATED_IPMA", message: "AVIF ipma box is truncated." });
              } else {
                const version = buf[iprpChild.dataStart];
                const flags =
                  (buf[iprpChild.dataStart + 1] << 16) |
                  (buf[iprpChild.dataStart + 2] << 8) |
                  buf[iprpChild.dataStart + 3];
                const entryCount = buf.readUInt32BE(iprpChild.dataStart + 4);
                let ipmaPos = iprpChild.dataStart + 8;
                const widePropIndex = (flags & 0x01) !== 0;

                for (let e = 0; e < entryCount; e += 1) {
                  const idBytes = version < 1 ? 2 : 4;
                  if (ipmaPos + idBytes + 1 > iprpChild.end) {
                    errors.push({ code: "AVIF_TRUNCATED_IPMA", message: "AVIF ipma entry truncated." });
                    break;
                  }
                  const itemId =
                    version < 1 ? buf.readUInt16BE(ipmaPos) : buf.readUInt32BE(ipmaPos);
                  ipmaPos += idBytes;
                  const assocCount = buf[ipmaPos];
                  ipmaPos += 1;

                  const existing = itemPropAssociations.get(itemId) || [];
                  for (let a = 0; a < assocCount; a += 1) {
                    const assocBytes = widePropIndex ? 2 : 1;
                    if (ipmaPos + assocBytes > iprpChild.end) {
                      errors.push({ code: "AVIF_TRUNCATED_IPMA", message: "AVIF ipma association truncated." });
                      break;
                    }
                    const propIdx = widePropIndex
                      ? buf.readUInt16BE(ipmaPos) & 0x7fff
                      : buf[ipmaPos] & 0x7f;
                    ipmaPos += assocBytes;
                    if (propIdx > 0) {
                      existing.push(propIdx);
                    }
                  }
                  itemPropAssociations.set(itemId, existing);
                }
              }
            }

            iprpPos = iprpChild.end;
          }
        }

        metaPos = child.end;
      }
      break;
    }

    pos = box.end;
  }

  if (errors.length > 0) {
    return makeResult({
      valid: false,
      detectedFormat: "avif",
      supportStatus: SUPPORT_STATUS.SUPPORTED_METADATA,
      metadataStatus: "MALFORMED",
      fileBytes,
      bytesInspected: buf.length,
      animated,
      details: {
        majorBrand: ftypInfo.majorBrand,
        compatibleBrands: ftypInfo.compatibleBrands,
        primaryItemId,
      },
      warnings,
      errors,
      limitations,
    });
  }

  // Strictly resolve primary item via pitm + ipma + ipco/ispe
  if (primaryItemId !== null && itemPropAssociations.has(primaryItemId)) {
    const associatedIndices = itemPropAssociations.get(primaryItemId);
    let primaryIspe = null;
    for (const propIdx of associatedIndices) {
      if (ispeByPropIndex.has(propIdx)) {
        primaryIspe = ispeByPropIndex.get(propIdx);
        break;
      }
    }
    if (primaryIspe) {
      if (primaryIspe.width === 0 || primaryIspe.height === 0) {
        errors.push({
          code: "AVIF_INVALID_DIMENSIONS",
          message: `Invalid AVIF primary item dimensions: ${primaryIspe.width}x${primaryIspe.height}.`,
        });
        return makeResult({
          valid: false,
          detectedFormat: "avif",
          supportStatus: SUPPORT_STATUS.SUPPORTED_METADATA,
          metadataStatus: "MALFORMED",
          fileBytes,
          bytesInspected: buf.length,
          animated,
          details: {
            majorBrand: ftypInfo.majorBrand,
            compatibleBrands: ftypInfo.compatibleBrands,
            primaryItemId,
          },
          errors,
          limitations,
        });
      }
      return makeResult({
        valid: true,
        detectedFormat: "avif",
        supportStatus: SUPPORT_STATUS.SUPPORTED_METADATA,
        metadataStatus: "PARSED",
        fileBytes,
        bytesInspected: buf.length,
        width: primaryIspe.width,
        height: primaryIspe.height,
        animated,
        details: {
          majorBrand: ftypInfo.majorBrand,
          compatibleBrands: ftypInfo.compatibleBrands,
          primaryItemId,
          ispeCount: ispeByPropIndex.size,
        },
        warnings,
        errors,
        limitations,
      });
    }
  }

  // Valid AVIF ftyp, but primary item ispe could not be resolved within supported subset
  limitations.push(
    hitReadCap
      ? `AVIF meta/ispe boxes exceeded bounded ${buf.length}-byte header read; dimensions left unresolved.`
      : foundMeta
        ? "AVIF primary item (pitm -> ipma -> ispe) could not be resolved; did not guess from first ispe."
        : "AVIF meta box not found within bounded header inspection; dimensions left unresolved.",
  );
  return makeResult({
    valid: true,
    detectedFormat: "avif",
    supportStatus: SUPPORT_STATUS.PARTIALLY_SUPPORTED,
    metadataStatus: "UNRESOLVED_METADATA",
    fileBytes,
    bytesInspected: buf.length,
    width: null,
    height: null,
    animated,
    details: {
      majorBrand: ftypInfo.majorBrand,
      compatibleBrands: ftypInfo.compatibleBrands,
      primaryItemId,
      ispeCount: ispeByPropIndex.size,
    },
    warnings,
    errors,
    limitations,
  });
}

/**
 * Parse a WOFF2 48-byte binary header.
 * @param {Buffer} buf
 * @param {number} fileBytes
 */
function parseWoff2(buf, fileBytes) {
  const errors = [];
  const warnings = [];
  const limitations = [
    "Header-only WOFF2 binary inspection performed; glyph coverage, language subsets, and font weights/styles are NOT decoded from header alone.",
  ];

  if (buf.length < 48) {
    errors.push({
      code: "WOFF2_TRUNCATED_HEADER",
      message: `WOFF2 header truncated: expected 48 bytes, got ${buf.length}.`,
    });
    return makeResult({
      valid: false,
      detectedFormat: "woff2",
      supportStatus: SUPPORT_STATUS.SUPPORTED_METADATA,
      metadataStatus: "MALFORMED",
      fileBytes,
      bytesInspected: buf.length,
      errors,
      limitations,
    });
  }

  const flavorRaw = buf.readUInt32BE(4);
  const declaredLength = buf.readUInt32BE(8);
  const numTables = buf.readUInt16BE(12);
  const reserved = buf.readUInt16BE(14);
  const totalSfntSize = buf.readUInt32BE(16);
  const totalCompressedSize = buf.readUInt32BE(20);
  const majorVersion = buf.readUInt16BE(24);
  const minorVersion = buf.readUInt16BE(26);

  if (declaredLength !== fileBytes) {
    errors.push({
      code: "WOFF2_LENGTH_MISMATCH",
      message: `WOFF2 header length (${declaredLength}) does not match actual file size (${fileBytes} bytes).`,
    });
  }
  if (numTables === 0) {
    errors.push({
      code: "WOFF2_INVALID_NUM_TABLES",
      message: "WOFF2 numTables must be > 0.",
    });
  }
  if (totalSfntSize === 0) {
    errors.push({
      code: "WOFF2_INVALID_SFNT_SIZE",
      message: "WOFF2 totalSfntSize must be > 0.",
    });
  }
  if (reserved !== 0) {
    warnings.push(`WOFF2 reserved header field is non-zero (${reserved}).`);
  }

  const flavorHex = `0x${flavorRaw.toString(16).padStart(8, "0")}`;
  const valid = errors.length === 0;
  return makeResult({
    valid,
    detectedFormat: "woff2",
    supportStatus: SUPPORT_STATUS.SUPPORTED_METADATA,
    metadataStatus: valid ? "PARSED" : "MALFORMED",
    fileBytes,
    bytesInspected: buf.length,
    width: null,
    height: null,
    animated: null,
    details: {
      flavor: flavorHex,
      declaredLength,
      numTables,
      totalSfntSize,
      totalCompressedSize,
      version: `${majorVersion}.${minorVersion}`,
    },
    warnings,
    errors,
    limitations,
  });
}

/**
 * Safely inspect bounded SVG text without executing anything.
 * Flags `<script`, `on*=`, `javascript:`, and `<foreignObject` active-content warnings.
 * @param {Buffer} buf
 * @param {number} fileBytes
 */
function parseSvg(buf, fileBytes) {
  const text = buf.toString("utf8");
  const warnings = [];
  const activeContentFlags = [];

  if (/<script\b/i.test(text)) {
    activeContentFlags.push("SVG_ACTIVE_SCRIPT");
    warnings.push("SVG contains <script> element (active content warning).");
  }
  if (/\bon[a-z]+\s*=/i.test(text)) {
    activeContentFlags.push("SVG_INLINE_EVENT_HANDLER");
    warnings.push("SVG contains inline event handler attribute (on*=).");
  }
  if (/javascript\s*:/i.test(text)) {
    activeContentFlags.push("SVG_JAVASCRIPT_URI");
    warnings.push("SVG contains javascript: URI.");
  }
  if (/<foreignObject\b/i.test(text)) {
    activeContentFlags.push("SVG_FOREIGN_OBJECT");
    warnings.push("SVG contains <foreignObject> element.");
  }

  const svgTagMatch = /<svg\b[^>]*>/i.exec(text);
  let viewBox = null;
  if (svgTagMatch) {
    const vbMatch = /\bviewBox\s*=\s*["']([^"']+)["']/i.exec(svgTagMatch[0]);
    if (vbMatch) viewBox = vbMatch[1].trim();
  }

  return makeResult({
    valid: true,
    detectedFormat: "svg",
    supportStatus: SUPPORT_STATUS.PARTIALLY_SUPPORTED,
    metadataStatus: "PARTIAL",
    fileBytes,
    bytesInspected: buf.length,
    width: null,
    height: null,
    animated: null,
    details: {
      viewBox,
      activeContentFlags,
      hasActiveContent: activeContentFlags.length > 0,
    },
    warnings,
    errors: [],
    limitations: [
      "Bounded text inspection of SVG only; SVG was not parsed into a DOM or executed.",
    ],
  });
}

/**
 * Inspect an in-memory Buffer (up to MAX_HEADER_READ_BYTES) for magic bytes and header metadata.
 *
 * @param {Buffer} buffer
 * @param {{ filePath?: string | null, fileBytes?: number }} [options]
 */
export function inspectAssetBuffer(buffer, options = {}) {
  if (!Buffer.isBuffer(buffer)) {
    throw new TypeError("inspectAssetBuffer expects a Buffer");
  }
  const filePath = options?.filePath ?? null;
  const fileBytes = typeof options?.fileBytes === "number" ? options.fileBytes : buffer.length;
  const declaredExtensionFormat = extensionToFormat(filePath);

  const finalize = (res) => {
    const extensionMismatch =
      declaredExtensionFormat !== null &&
      res.detectedFormat !== "unknown" &&
      declaredExtensionFormat !== res.detectedFormat;
    return {
      ...res,
      declaredExtensionFormat,
      extensionMismatch,
    };
  };

  if (buffer.length === 0) {
    return finalize(
      makeResult({
        valid: false,
        detectedFormat: "unknown",
        supportStatus: SUPPORT_STATUS.UNSUPPORTED_FORMAT,
        metadataStatus: "MALFORMED",
        fileBytes,
        bytesInspected: 0,
        errors: [{ code: "EMPTY_FILE", message: "Asset file is empty (0 bytes)." }],
      }),
    );
  }

  // 1. PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return finalize(parsePng(buffer, fileBytes));
  }

  // 2. JPEG: FF D8
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xd8) {
    return finalize(parseJpeg(buffer, fileBytes));
  }

  // 3. WebP: RIFF .... WEBP
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return finalize(parseWebp(buffer, fileBytes));
  }

  // 4. WOFF2: wOF2
  if (buffer.length >= 4 && buffer.toString("ascii", 0, 4) === "wOF2") {
    return finalize(parseWoff2(buffer, fileBytes));
  }

  // 5. ISOBMFF (AVIF / MP4): ftyp at offset 4
  if (buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp") {
    const ftypBox = readIsoBox(buffer, 0, buffer.length);
    if (!ftypBox.error && !ftypBox.truncatedByBuffer && ftypBox.dataStart + 8 <= ftypBox.end) {
      const majorBrand = buffer.toString("ascii", ftypBox.dataStart, ftypBox.dataStart + 4);
      const compatibleBrands = [];
      for (let off = ftypBox.dataStart + 8; off + 4 <= ftypBox.end; off += 4) {
        compatibleBrands.push(buffer.toString("ascii", off, off + 4));
      }
      const allBrands = [majorBrand, ...compatibleBrands];
      if (allBrands.includes("avif") || allBrands.includes("avis")) {
        return finalize(parseAvif(buffer, fileBytes, { majorBrand, compatibleBrands }));
      }
      if (
        allBrands.includes("mp41") ||
        allBrands.includes("mp42") ||
        allBrands.includes("isom") ||
        allBrands.includes("M4V ")
      ) {
        return finalize(
          makeResult({
            valid: true,
            detectedFormat: "mp4",
            supportStatus: SUPPORT_STATUS.REQUIRES_OPTIONAL_PROVIDER,
            metadataStatus: "UNRESOLVED_METADATA",
            fileBytes,
            bytesInspected: buffer.length,
            details: { majorBrand, compatibleBrands, suggestedProvider: "ffmpeg" },
            limitations: ["MP4 video stream inspection requires an optional provider (e.g. ffmpeg)."],
          }),
        );
      }
    }
  }

  // 6. WebM (EBML header: 1A 45 DF A3)
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return finalize(
      makeResult({
        valid: true,
        detectedFormat: "webm",
        supportStatus: SUPPORT_STATUS.REQUIRES_OPTIONAL_PROVIDER,
        metadataStatus: "UNRESOLVED_METADATA",
        fileBytes,
        bytesInspected: buffer.length,
        details: { suggestedProvider: "ffmpeg" },
        limitations: ["WebM video stream inspection requires an optional provider (e.g. ffmpeg)."],
      }),
    );
  }

  // 7. GIF: GIF87a / GIF89a
  if (
    buffer.length >= 6 &&
    (buffer.toString("ascii", 0, 6) === "GIF87a" || buffer.toString("ascii", 0, 6) === "GIF89a")
  ) {
    const width = buffer.length >= 10 ? buffer.readUInt16LE(6) : null;
    const height = buffer.length >= 10 ? buffer.readUInt16LE(8) : null;
    return finalize(
      makeResult({
        valid: width !== null && height !== null && width > 0 && height > 0,
        detectedFormat: "gif",
        supportStatus: SUPPORT_STATUS.PARTIALLY_SUPPORTED,
        metadataStatus: width && height ? "PARTIAL" : "MALFORMED",
        fileBytes,
        bytesInspected: buffer.length,
        width: width || null,
        height: height || null,
        details: { version: buffer.toString("ascii", 0, 6) },
      }),
    );
  }

  // 8. ICO: 00 00 01 00
  if (
    buffer.length >= 6 &&
    buffer[0] === 0x00 &&
    buffer[1] === 0x00 &&
    buffer[2] === 0x01 &&
    buffer[3] === 0x00
  ) {
    return finalize(
      makeResult({
        valid: true,
        detectedFormat: "ico",
        supportStatus: SUPPORT_STATUS.PARTIALLY_SUPPORTED,
        metadataStatus: "PARTIAL",
        fileBytes,
        bytesInspected: buffer.length,
        details: { imageCount: buffer.readUInt16LE(4) },
      }),
    );
  }

  // 9. WOFF 1.0: wOFF
  if (buffer.length >= 4 && buffer.toString("ascii", 0, 4) === "wOFF") {
    return finalize(
      makeResult({
        valid: true,
        detectedFormat: "woff",
        supportStatus: SUPPORT_STATUS.PARTIALLY_SUPPORTED,
        metadataStatus: "PARTIAL",
        fileBytes,
        bytesInspected: buffer.length,
        limitations: ["Legacy WOFF 1.0 format detected; WOFF2 is required for bundled Formforge fonts."],
      }),
    );
  }

  // 10. OTF (OTTO) and TTF (00 01 00 00 or true)
  if (buffer.length >= 4 && buffer.toString("ascii", 0, 4) === "OTTO") {
    return finalize(
      makeResult({
        valid: true,
        detectedFormat: "otf",
        supportStatus: SUPPORT_STATUS.PARTIALLY_SUPPORTED,
        metadataStatus: "PARTIAL",
        fileBytes,
        bytesInspected: buffer.length,
        limitations: ["OpenType (.otf) font detected; full table inspection requires optional provider (fonttools)."],
      }),
    );
  }
  if (
    buffer.length >= 4 &&
    ((buffer[0] === 0x00 && buffer[1] === 0x01 && buffer[2] === 0x00 && buffer[3] === 0x00) ||
      buffer.toString("ascii", 0, 4) === "true")
  ) {
    return finalize(
      makeResult({
        valid: true,
        detectedFormat: "ttf",
        supportStatus: SUPPORT_STATUS.PARTIALLY_SUPPORTED,
        metadataStatus: "PARTIAL",
        fileBytes,
        bytesInspected: buffer.length,
        limitations: ["TrueType (.ttf) font detected; full table inspection requires optional provider (fonttools)."],
      }),
    );
  }

  // 11. SVG (bounded UTF-8 text check)
  const headText = buffer.subarray(0, Math.min(buffer.length, 1024)).toString("utf8").trimStart();
  if (
    /^<svg\b/i.test(headText) ||
    (/^<\?xml\b/i.test(headText) && /<svg\b/i.test(buffer.toString("utf8"))) ||
    (/^<!--/.test(headText) && /<svg\b/i.test(buffer.toString("utf8")))
  ) {
    return finalize(parseSvg(buffer, fileBytes));
  }

  // 12. Unsupported / unknown format
  return finalize(
    makeResult({
      valid: false,
      detectedFormat: "unknown",
      supportStatus: SUPPORT_STATUS.UNSUPPORTED_FORMAT,
      metadataStatus: "UNRESOLVED_METADATA",
      fileBytes,
      bytesInspected: buffer.length,
      errors: [
        {
          code: "UNSUPPORTED_FORMAT",
          message: "Unrecognized binary signature or unsupported asset format.",
        },
      ],
    }),
  );
}

/**
 * Inspect an asset file on disk using bounded native fs reads (<= 128 KB).
 *
 * @param {string} filePath
 * @param {{ maxReadBytes?: number }} [options]
 */
export function inspectAssetFile(filePath, options = {}) {
  const maxBytes = Math.min(
    MAX_HEADER_READ_BYTES,
    Math.max(64, Number.isInteger(options?.maxReadBytes) ? options.maxReadBytes : MAX_HEADER_READ_BYTES),
  );

  let fd = null;
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) {
      return makeResult({
        valid: false,
        detectedFormat: "unknown",
        declaredExtensionFormat: extensionToFormat(filePath),
        supportStatus: SUPPORT_STATUS.UNSUPPORTED_FORMAT,
        metadataStatus: "MALFORMED",
        errors: [{ code: "NOT_A_FILE", message: `Target path is not a regular file: ${filePath}` }],
      });
    }

    const toRead = Math.min(stat.size, maxBytes);
    const buf = Buffer.allocUnsafe(toRead);
    fd = fs.openSync(filePath, "r");
    let totalRead = 0;
    while (totalRead < toRead) {
      const n = fs.readSync(fd, buf, totalRead, toRead - totalRead, totalRead);
      if (n <= 0) break;
      totalRead += n;
    }
    const sliced = totalRead === toRead ? buf : buf.subarray(0, totalRead);
    return inspectAssetBuffer(sliced, { filePath, fileBytes: stat.size });
  } catch (err) {
    const code = err && typeof err === "object" && err.code === "ENOENT" ? "FILE_NOT_FOUND" : "IO_READ_ERROR";
    return makeResult({
      valid: false,
      detectedFormat: "unknown",
      declaredExtensionFormat: extensionToFormat(filePath),
      supportStatus: SUPPORT_STATUS.UNSUPPORTED_FORMAT,
      metadataStatus: "MALFORMED",
      errors: [
        {
          code,
          message: err instanceof Error ? err.message : String(err),
        },
      ],
    });
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore close error
      }
    }
  }
}
