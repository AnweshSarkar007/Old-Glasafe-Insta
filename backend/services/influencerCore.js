// Creator persistence boundaries. All operations run through the authenticated
// Express service role; browser clients never receive Supabase credentials.
const MAX_BIGINT = 9223372036854775807n;
const { isDeepStrictEqual } = require("node:util");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CREATOR_TEAMS = new Set(["SOCIAL", "MARKETING"]);
const APPROACH_CHANNELS = new Map([["whatsapp", "Whatsapp"], ["call", "Call"], ["email", "Email"], ["instagram", "Instagram"]]);
const CREATOR_WORKFLOW_NEGOTIATION_DECISIONS = new Set(["above_closing_rate", "awaiting_founder_confirmation", "team_accepted"]);
const CREATOR_WORKFLOW_NEGOTIATION_ACTIONS = new Set(["execution", "send_request_to_anshul", "renegotiate", "founder_confirmation"]);
const CREATOR_WORKFLOW_ROUND_STATUSES = new Set(["pending", "renegotiate", "accepted"]);
const CREATOR_PROFILE_COLUMNS = "id, name, instagram_profile_url, instagram_username, contact_number, email, manager_contact_number, manager_email, city, content_categories, content_language, assigned_team_member_id, found_by_employee_id, recorded_by_employee_id, followers_count, highest_reel_views, audience_location, previously_worked, ads_running_currently, creator_team, relationship_status, merged_into_creator_profile_id, archived_at, archived_by, archive_reason, created_at, updated_at";

class CreatorError extends Error {
  constructor(message, status = 400, code = null) {
    super(message);
    this.status = status;
    if (code) this.code = code;
  }
}

function objectInput(value, name) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new CreatorError(`${name} must be an object`);
  }
  return value;
}

function text(value, name, max, required = false) {
  if (value === undefined || value === null || value === "") {
    if (required) throw new CreatorError(`${name} is required`);
    return null;
  }
  if (typeof value !== "string") throw new CreatorError(`${name} must be text`);
  const clean = value.trim();
  if (!clean && required) throw new CreatorError(`${name} is required`);
  if (clean.length > max) throw new CreatorError(`${name} is too long`);
  return clean || null;
}

function exactInteger(value, name) {
  if (value === undefined || value === null || value === "") return null;
  const raw = typeof value === "number" && Number.isSafeInteger(value) ? String(value) : value;
  if (typeof raw !== "string" || !/^(0|[1-9]\d{0,18})$/.test(raw) || BigInt(raw) > MAX_BIGINT) {
    throw new CreatorError(`${name} must be a non-negative whole number within range`);
  }
  return raw;
}

function exactDecimal(value, name, maxWholeDigits, maxValue) {
  if (value === undefined || value === null || value === "") return null;
  const raw = typeof value === "number" && Number.isFinite(value) ? String(value) : value;
  if (typeof raw !== "string" || !new RegExp(`^(?:0|[1-9]\\d{0,${maxWholeDigits - 1}})(?:\\.\\d{1,2})?$`).test(raw) || (maxValue !== null && Number(raw) > maxValue)) {
    throw new CreatorError(`${name} must be a non-negative amount with at most two decimal places`);
  }
  return raw;
}

function runningAds(value, required = false) {
  const count = exactInteger(value, "Ads running currently");
  if (count === null) {
    if (required) throw new CreatorError("Ads running currently is required");
    return "0";
  }
  if (BigInt(count) > 2147483647n) throw new CreatorError("Ads running currently is too large");
  return count;
}

function creatorTeam(value, required = false) {
  if (value === undefined || value === null || value === "") {
    if (required) throw new CreatorError("Creator team is required");
    return null;
  }
  let normalized = typeof value === "string" ? value.trim().toUpperCase() : "";
  if (normalized === "PERFORMANCE") normalized = "MARKETING";
  if (!CREATOR_TEAMS.has(normalized)) {
    throw new CreatorError("Creator team must be social or performance");
  }
  return normalized;
}

function optionalTime(value, name) {
  const raw = text(value, name, 40);
  if (!raw) return null;
  const parts = raw.match(/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d)(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/);
  if (!parts) {
    throw new CreatorError(`${name} must include a timezone`);
  }
  const [year, month, day, hour, minute, second] = parts.slice(1).map(Number);
  const wall = new Date(Date.UTC(year, month - 1, day, hour, minute, second || 0));
  if (year < 1000 || wall.getUTCFullYear() !== year || wall.getUTCMonth() !== month - 1 ||
      wall.getUTCDate() !== day || wall.getUTCHours() !== hour || wall.getUTCMinutes() !== minute ||
      wall.getUTCSeconds() !== (second || 0)) throw new CreatorError(`${name} is not a valid date`);
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) throw new CreatorError(`${name} is not a valid date`);
  return date.toISOString();
}

function normalizeInstagramUsername(value) {
  const raw = text(value, "Instagram username", 300, true);
  if (!raw) return null;
  let username = raw;
  if (/^https:\/\//i.test(raw)) {
    let parsed;
    try { parsed = new URL(raw); } catch { throw new CreatorError("Invalid Instagram profile URL"); }
    if (parsed.protocol !== "https:" || !["instagram.com", "www.instagram.com"].includes(parsed.hostname.toLowerCase())) {
      throw new CreatorError("Instagram profile URL must be an HTTPS instagram.com link");
    }
    const path = parsed.pathname.split("/").filter(Boolean);
    if (path.length !== 1) throw new CreatorError("Instagram profile URL must point to one creator profile");
    username = path[0];
  } else {
    username = raw.replace(/^@/, "");
  }
  username = username.toLowerCase();
  if (!/^[a-z0-9._]{1,30}$/.test(username)) throw new CreatorError("Invalid Instagram username");
  return username;
}

function normalizeProfile(value, options = {}) {
  const input = objectInput(value, "Profile");
  const name = text(input.name, "Creator name", 120, options.allowBlankName !== true);
  const username = normalizeInstagramUsername(input.instagram_username);
  const url = text(input.instagram_profile_url, "Instagram profile URL", 300);
  if (url) {
    let parsed;
    try { parsed = new URL(url); } catch { throw new CreatorError("Invalid Instagram profile URL"); }
    if (parsed.protocol !== "https:" || !["instagram.com", "www.instagram.com"].includes(parsed.hostname)) {
      throw new CreatorError("Instagram profile URL must be an HTTPS instagram.com link");
    }
  }
  const email = text(input.email, "Email", 254);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new CreatorError("Invalid email");
  const managerEmail = text(input.manager_email, "Manager email", 254);
  if (managerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(managerEmail)) throw new CreatorError("Invalid manager email");
  if (!Array.isArray(input.content_categories ?? [])) throw new CreatorError("Content categories must be a list");
  const categories = (input.content_categories || []).map(item => text(item, "Content category", 80, true));
  if (categories.length > 20) throw new CreatorError("Too many content categories");
  if (typeof input.previously_worked !== "boolean") throw new CreatorError("Previously worked must be Yes or No");
  const assigned = text(input.assigned_team_member_id, "Assigned team member", 36);
  if (assigned && !UUID.test(assigned)) throw new CreatorError("Invalid assigned team member");
  const followers = exactInteger(input.followers_count, "Followers count");
  if (followers === null) throw new CreatorError("Followers count is required");
  const relationshipStatus = input.relationship_status ?? "previously_worked";
  if (!["not_worked_yet", "currently_working", "previously_worked"].includes(relationshipStatus)) throw new CreatorError("Invalid creator relationship status");
  const profile = {
    name, instagram_username: username, instagram_profile_url: url,
    contact_number: text(input.contact_number, "Contact number", 40), email,
    manager_contact_number: text(input.manager_contact_number, "Manager contact number", 40), manager_email: managerEmail,
    city: text(input.city, "City", 120), content_categories: categories,
    content_language: text(input.content_language, "Content language", 120),
    previously_worked: input.previously_worked, relationship_status: relationshipStatus, assigned_team_member_id: assigned,
    followers_count: followers, highest_reel_views: exactInteger(input.highest_reel_views, "Highest reel views"),
    audience_location: text(input.audience_location, "Audience location", 250)
  };
  if (Object.hasOwn(input, "creator_team")) profile.creator_team = creatorTeam(input.creator_team, true);
  if (Object.hasOwn(input, "total_amount_spent") || Object.hasOwn(input, "ads_running_currently")) {
    const amount = exactDecimal(input.total_amount_spent, "Total amount spent", 10, null);
    if (amount === null) throw new CreatorError("Total amount spent is required");
    profile.total_amount_spent = amount;
    profile.ads_running_currently = runningAds(input.ads_running_currently, true);
  }
  return profile;
}

function normalizeCreatorAccount(value) {
  const input = objectInput(value, "Instagram account");
  const username = normalizeInstagramUsername(input.instagram_username);
  const url = text(input.instagram_profile_url, "Instagram profile URL", 300);
  if (url) {
    let parsed;
    try { parsed = new URL(url); } catch { throw new CreatorError("Invalid Instagram profile URL"); }
    if (parsed.protocol !== "https:" || !["instagram.com", "www.instagram.com"].includes(parsed.hostname)) {
      throw new CreatorError("Instagram profile URL must be an HTTPS instagram.com link");
    }
  }
  return {
    instagram_username: username,
    instagram_profile_url: url || `https://www.instagram.com/${encodeURIComponent(username)}/`,
    followers_count: exactInteger(input.followers_count, "Followers count")
  };
}

function dateOnly(value, name, required = false) {
  const raw = text(value, name, 10, required);
  if (!raw) return null;
  const parts = raw.match(/^(\d{4})-(\d\d)-(\d\d)$/);
  if (!parts) throw new CreatorError(`${name} must be a valid date`);
  const [year, month, day] = parts.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new CreatorError(`${name} must be a valid date`);
  }
  return raw;
}

function currentIstDateOnly() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date()).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function httpUrl(value, name, required = true) {
  const raw = text(value, name, 1000, required);
  if (!raw) return null;
  let parsed;
  try { parsed = new URL(raw); } catch { throw new CreatorError(`${name} must be a valid URL`); }
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new CreatorError(`${name} must use HTTP or HTTPS`);
  return raw;
}

function limitedWords(value, name, maxWords, maxCharacters, required = true) {
  const clean = text(value, name, maxCharacters, required);
  if (!clean) return null;
  if (clean.split(/\s+/).filter(Boolean).length > maxWords) {
    throw new CreatorError(`${name} must be ${maxWords} words or fewer`);
  }
  return clean;
}

function approachChannel(value, { required = true } = {}) {
  const requested = (Array.isArray(value) ? value : String(value || "").split(","))
    .filter(item => String(item || "").trim());
  if (!requested.length && required) throw new CreatorError("Select at least one Approach channel");
  return [...new Set(requested.map(item => {
    const normalized = text(item, "Approached via", 20, true)?.toLowerCase();
    const channel = APPROACH_CHANNELS.get(normalized);
    if (!channel) throw new CreatorError("Approached via must be Whatsapp, Call, Email, or Instagram");
    return channel;
  }))];
}

function quoteMoney(value, name) {
  const amount = exactDecimal(value, name, 10, 9999999999.99);
  return amount;
}

function moneyCents(value, name) {
  const amount = exactDecimal(value, name, 10, 9999999999.99);
  if (amount === null) return null;
  const [whole, fraction = ""] = amount.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

function formatMoneyString(cents) {
  const whole = cents / 100n;
  const fraction = String(cents % 100n).padStart(2, "0");
  return fraction === "00" ? String(whole) : `${whole}.${fraction.replace(/0$/, "")}`;
}

function fixedMoneyFromCents(cents) {
  return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}

function sumMoneyRows(rows, field) {
  return fixedMoneyFromCents(rows.reduce((sum, row) => sum + (moneyCents(String(row[field] ?? "0"), field) || 0n), 0n));
}

function normalizePaymentAdRights(value, current = {}) {
  if (Object.hasOwn(value, "ad_rights_entries")) {
    const rawEntries = text(value.ad_rights_entries, "AD Rights entries", 20000);
    if (!rawEntries) return { provided: true, value: null };
    let entries;
    try { entries = JSON.parse(rawEntries); } catch { throw new CreatorError("AD Rights entries must be valid JSON"); }
    if (!Array.isArray(entries) || entries.length > 50) throw new CreatorError("AD Rights entries must contain 50 records or fewer");
    const normalized = entries.map((entry, index) => {
      const row = objectInput(entry, `AD Rights ${index + 1}`);
      const rate = exactDecimal(row.rate, `AD Rights ${index + 1} rate`, 10, 9999999999.99);
      const months = exactInteger(row.months, `AD Rights ${index + 1} months`);
      if (rate === null || months === null) throw new CreatorError(`AD Rights ${index + 1} rate and number of months must be entered together`);
      if (BigInt(months) < 1n || BigInt(months) > 2147483647n) throw new CreatorError(`AD Rights ${index + 1} months must be a positive whole number within range`);
      const rateCents = moneyCents(rate, `AD Rights ${index + 1} rate`);
      const totalCents = rateCents * BigInt(months);
      return `${rate}*${months}=${formatMoneyString(totalCents)}`;
    });
    return { provided: true, value: normalized.length ? normalized.join(";") : null };
  }
  const hasRate = Object.hasOwn(value, "ad_rights_rate");
  const hasMonths = Object.hasOwn(value, "ad_rights_months");
  if (!hasRate && !hasMonths) return { provided: false, value: current.payment_ad_rights ?? null };
  if (hasRate !== hasMonths) throw new CreatorError("AD Rights rate and number of months must be entered together");
  const rate = exactDecimal(value.ad_rights_rate, "AD Rights rate", 10, 9999999999.99);
  const months = exactInteger(value.ad_rights_months, "AD Rights months");
  if (rate === null && months === null) return { provided: true, value: null };
  if (rate === null || months === null) throw new CreatorError("AD Rights rate and number of months must be entered together");
  if (BigInt(months) < 1n || BigInt(months) > 2147483647n) throw new CreatorError("AD Rights months must be a positive whole number within range");
  const rateCents = moneyCents(rate, "AD Rights rate");
  const totalCents = rateCents * BigInt(months);
  return { provided: true, value: `${rate}*${months}=${formatMoneyString(totalCents)}` };
}

function normalizeApproachQuote(value, { allowIncomplete = false } = {}) {
  const input = allowIncomplete && (value === undefined || value === null)
    ? { videos: [], ad_rights: [] } : objectInput(value, "First quote");
  const videoRows = input.videos ?? (allowIncomplete ? [] : null);
  const adRightsRows = input.ad_rights ?? (allowIncomplete ? [] : null);
  if (!Array.isArray(videoRows) || (!allowIncomplete && videoRows.length < 1) || videoRows.length > 50) {
    throw new CreatorError("Creator quotation must contain between 1 and 50 Content rows");
  }
  if (!Array.isArray(adRightsRows) || adRightsRows.length > 50) {
    throw new CreatorError("Ad Rights records must be a list of 50 records or fewer");
  }
  let videoTotalCents = 0n;
  let adRightsTotalCents = 0n;
  const videos = videoRows.map((value, index) => {
    const row = objectInput(value, `Video ${index + 1}`);
    const videoCost = quoteMoney(row.video_cost, `Video ${index + 1} cost`);
    if (!allowIncomplete && index === 0 && videoCost === null) throw new CreatorError("Content 1 price is required");
    const months = exactInteger(row.ad_rights_months, `Video ${index + 1} Ad Rights months`);
    const amount = quoteMoney(row.ad_rights_amount, `Video ${index + 1} Ad Rights amount`);
    if ((months === null) !== (amount === null)) throw new CreatorError(`Video ${index + 1} Ad Rights months and amount must be entered together`);
    if (months !== null && BigInt(months) < 1n) throw new CreatorError(`Video ${index + 1} Ad Rights months must be positive`);
    videoTotalCents += moneyCents(videoCost, `Video ${index + 1} cost`) || 0n;
    if (months !== null && amount !== null) adRightsTotalCents += (moneyCents(amount, `Video ${index + 1} Ad Rights amount`) || 0n) * BigInt(months);
    return {
      video_number: index + 1,
      video_cost: videoCost,
      ad_rights_months: months,
      ad_rights_amount: amount
    };
  });
  const adRights = adRightsRows.map((value, index) => {
    const row = objectInput(value, `Ad Rights ${index + 1}`);
    const months = exactInteger(row.months, `Ad Rights ${index + 1} months`);
    const amount = quoteMoney(row.amount, `Ad Rights ${index + 1} amount`);
    if ((months === null) !== (amount === null)) throw new CreatorError(`Ad Rights ${index + 1} months and amount must be entered together`);
    if (months !== null && BigInt(months) < 1n) throw new CreatorError(`Ad Rights ${index + 1} months must be positive`);
    if (months !== null && amount !== null) adRightsTotalCents += (moneyCents(amount, `Ad Rights ${index + 1} amount`) || 0n) * BigInt(months);
    return { months, amount };
  });
  const maxQuoteCents = 999999999999n;
  if (videoTotalCents > maxQuoteCents || adRightsTotalCents > maxQuoteCents || videoTotalCents + adRightsTotalCents > maxQuoteCents) {
    throw new CreatorError("Quote total is too large");
  }
  return {
    first_quote: { videos, ad_rights: adRights },
    video_total: formatMoneyString(videoTotalCents),
    ad_rights_total: formatMoneyString(adRightsTotalCents),
    quotation: formatMoneyString(videoTotalCents + adRightsTotalCents)
  };
}

function normalizeApproach(value, { allowIncomplete = false } = {}) {
  const input = objectInput(value, "Approach");
  const conceptIdea = limitedWords(input.concept_idea, "Concept of Idea", 100, 1000, false);
  const conceptLink = httpUrl(input.concept_link, "Concept Link", false);
  const scriptLink = httpUrl(input.script_link, "Script Link", false);
  const channels = approachChannel(input.approached_via, { required: !allowIncomplete });
  const approach = {
    approach_concept_idea: conceptIdea,
    approach_concept_link: conceptLink,
    approach_script_link: scriptLink,
    approach_remarks: text(input.remarks, "Remarks", 5000),
    approach_date: dateOnly(input.approach_date, "Approach date", !allowIncomplete),
    approach_channels: channels,
    approached_via: channels[0],
    ...normalizeApproachQuote(input.quote, { allowIncomplete })
  };
  return approach;
}

function normalizeApproachCommunicationFiles(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > 50) {
    throw new CreatorError("Upload up to 50 communication files");
  }
  return value.map((file, index) => {
    const input = objectInput(file, `Communication file ${index + 1}`);
    const id = text(input.id, `Communication file ${index + 1} id`, 80, true);
    const path = text(input.path, `Communication file ${index + 1} path`, 1000, true);
    const storageBucket = text(input.storage_bucket, `Communication file ${index + 1} bucket`, 120);
    const fileName = text(input.file_name, `Communication file ${index + 1} name`, 255, true);
    const contentType = text(input.content_type, `Communication file ${index + 1} type`, 160) || "application/octet-stream";
    const size = exactInteger(input.size, `Communication file ${index + 1} size`);
    return { id, path, storage_bucket: storageBucket || null, file_name: fileName, content_type: contentType, size };
  });
}

function normalizeCreatorWorkflowNegotiation(value, firstQuoteValue) {
  const input = objectInput(value, "Negotiation");
  const firstQuote = quoteMoney(firstQuoteValue, "Creator Quotation");
  if (firstQuote === null || Number(firstQuote) <= 0) {
    throw new CreatorError("Save a valid Creator Quotation in Approach before starting Negotiation");
  }
  const negotiatedRate = quoteMoney(input.negotiated_rate, "Negotiated Rate");
  if (negotiatedRate === null) throw new CreatorError("Negotiated Rate is required");
  const decision = text(input.negotiation_decision, "Negotiation decision", 40, true)?.toLowerCase();
  if (!CREATOR_WORKFLOW_NEGOTIATION_DECISIONS.has(decision)) {
    throw new CreatorError("Invalid Negotiation decision");
  }
  const nextAction = text(input.negotiation_next_action, "Negotiation next action", 40);
  if (nextAction && !CREATOR_WORKFLOW_NEGOTIATION_ACTIONS.has(nextAction)) {
    throw new CreatorError("Invalid Negotiation next action");
  }
  if (!Array.isArray(input.negotiation_rounds)) {
    throw new CreatorError("Negotiation rounds must be a list");
  }
  const rounds = input.negotiation_rounds.map((value, index) => {
    const round = objectInput(value, `Quotation round ${index + 2}`);
    const quotationNumber = exactInteger(round.quotation_number, "Quotation number");
    if (quotationNumber === null || Number(quotationNumber) !== index + 2) {
      throw new CreatorError("Quotation rounds must be ordered from the Second Quotation onward");
    }
    const status = text(round.status, "Quotation status", 20, true)?.toLowerCase();
    if (!CREATOR_WORKFLOW_ROUND_STATUSES.has(status)) throw new CreatorError("Invalid quotation round status");
    const price = quoteMoney(round.price, `Quotation ${quotationNumber} price`);
    if (status !== "pending" && price === null) throw new CreatorError(`Quotation ${quotationNumber} price is required`);
    return { quotation_number: Number(quotationNumber), price, status };
  });
  const acceptedRounds = rounds.filter(round => round.status === "accepted");
  if (acceptedRounds.length > 1) throw new CreatorError("Only one quotation round can be accepted");
  const acceptedNumberRaw = exactInteger(input.accepted_quotation_number, "Accepted quotation number");
  const acceptedNumber = acceptedNumberRaw === null ? null : Number(acceptedNumberRaw);
  const acceptedPrice = quoteMoney(input.accepted_quotation_price, "Accepted quotation price");
  if ((acceptedNumber === null) !== (acceptedPrice === null)) {
    throw new CreatorError("Accepted quotation number and price must be entered together");
  }
  const completed = input.negotiation_completed;
  const paymentAvailable = input.payment_available;
  if (typeof completed !== "boolean" || typeof paymentAvailable !== "boolean") {
    throw new CreatorError("Negotiation completion and Payment availability must be true or false");
  }
  const highestClosingRate = Number(firstQuote) * 0.3;
  if (decision === "above_closing_rate") {
    if (Number(negotiatedRate) <= highestClosingRate || !["send_request_to_anshul", "renegotiate"].includes(nextAction) || completed || paymentAvailable) {
      throw new CreatorError("A quotation above Our Quotation Limit must be sent for Founder approval or renegotiated");
    }
    if (acceptedRounds.length) throw new CreatorError("A quotation awaiting Founder approval cannot already be marked accepted");
    if (nextAction === "send_request_to_anshul" && acceptedNumber !== null) {
      const initialRateRequested = acceptedNumber === 1 && acceptedRounds.length === 0 && acceptedPrice === negotiatedRate;
      const requestedRound = rounds.find(round => round.quotation_number === acceptedNumber && round.status === "pending");
      const laterRoundRequested = requestedRound && requestedRound.price === acceptedPrice && acceptedPrice === negotiatedRate;
      if (!initialRateRequested && !laterRoundRequested) {
        throw new CreatorError("Founder approval must reference the quotation currently being requested");
      }
    }
  } else if (decision === "team_accepted") {
    throw new CreatorError("Negotiated quotations require Founder confirmation");
  } else {
    const acceptedRound = acceptedRounds[0];
    const initialRateAccepted = acceptedNumber === 1 && acceptedRounds.length === 0 && acceptedPrice === negotiatedRate;
    const laterRoundAccepted = acceptedRound && acceptedNumber === acceptedRound.quotation_number && acceptedPrice === acceptedRound.price;
    if ((!initialRateAccepted && !laterRoundAccepted) ||
        nextAction !== "founder_confirmation" || completed || paymentAvailable) {
      throw new CreatorError("A negotiated quotation requires Founder confirmation");
    }
  }
  const founderRequestWithPrice = decision === "above_closing_rate" && nextAction === "send_request_to_anshul";
  if (!["awaiting_founder_confirmation", "team_accepted"].includes(decision) && !founderRequestWithPrice && (acceptedRounds.length || acceptedNumber !== null || acceptedPrice !== null)) {
    throw new CreatorError("Accepted quotation details require an accepted quotation decision");
  }
  return {
    negotiated_rate: negotiatedRate,
    negotiation_decision: decision,
    negotiation_next_action: nextAction,
    negotiation_rounds: rounds,
    accepted_quotation_number: acceptedNumber,
    accepted_quotation_price: acceptedPrice,
    negotiation_completed: completed,
    negotiation_saved_at: new Date().toISOString(),
    payment_available: paymentAvailable
  };
}

function creatorId(value) {
  if (typeof value !== "string" || !UUID.test(value)) throw new CreatorError("Invalid creator ID");
  return value;
}

function timestampEpochMicros(value) {
  if (typeof value !== "string") return null;
  const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:?\d{2})$/.exec(value);
  if (!match) return null;
  const wholeSecond = Date.parse(`${match[1]}T${match[2]}${match[4]}`);
  if (!Number.isFinite(wholeSecond)) return null;
  const micros = (match[3] || "").padEnd(6, "0").slice(0, 6);
  return BigInt(wholeSecond) * 1000n + BigInt(micros || "0");
}

function pageOptions(input) {
  const offset = input.offset === undefined ? 0 : Number(input.offset);
  const limit = input.limit === undefined ? 50 : Number(input.limit);
  if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
    throw new CreatorError("Invalid page size or offset");
  }
  return { offset, limit };
}

function creatorWorkStatus(work, legacy = work?.work_data || {}) {
  const storedStatus = String(work?.work_status || "");
  if (storedStatus === "cancelled") return storedStatus;
  if (storedStatus === "rejected" || legacy?.quotation_status === "declined") return "rejected";
  // Content progress and payment settlement are independent. A paid work can
  // still have videos or revisions outstanding, so preserve its content state.
  if (["content_pending", "content_complete"].includes(storedStatus)) return storedStatus;
  if (work?.creator_settlement_status === "fully_paid") return "payment_complete";
  if (legacy?.payment_done_at) return "payment_complete";
  if (legacy?.payment_invoice_path) return "payment_pending";
  if (work?.work_status === "execution_complete") return "execution_complete";
  if (legacy?.execution_saved_at) return "execution_complete";
  if (legacy?.negotiation_completed) return "negotiation_complete";
  if (work?.accepted_offer_id && storedStatus === "negotiation_complete") return storedStatus;
  if (legacy?.approach_completed) return "approach_complete";
  return storedStatus && storedStatus !== "payment_complete" ? storedStatus : "not_started";
}

function creatorWorkIsClosed(work) {
  const status = String(work?.work_status || "");
  if (["cancelled", "rejected"].includes(status)) return true;
  // A legacy payment-complete projection must not close the relationship when
  // the normalized content ledger still shows undelivered or unknown units.
  // Older callers without content_status retain their prior behavior.
  if (status === "payment_complete") {
    return work?.content_status
      ? work.content_status.content_status === "content_complete"
      : true;
  }
  if (status === "content_complete") {
    if (["unpaid", "partially_paid", "fully_paid"].includes(work?.creator_settlement_status)) {
      return work.creator_settlement_status === "fully_paid";
    }
    return Boolean(work?.work_data?.payment_done_at);
  }
  return false;
}

function creatorWorkIsActiveForRelationship(work) {
  return !work?.is_historical && !work?.archived_at && !creatorWorkIsClosed(work);
}

function creatorRelationshipStatus(profile, works) {
  if (works.some(creatorWorkIsActiveForRelationship)) return "currently_working";
  const hasPriorWork = Boolean(profile?.previously_worked) || works.some(work =>
    !["cancelled", "rejected"].includes(work.work_status)
  );
  return hasPriorWork ? "previously_worked" : "not_worked_yet";
}

function creatorWorkTeam(work, legacy = work?.work_data || {}) {
  const value = String(work?.creator_team || legacy?.creator_team || "").trim().toUpperCase();
  if (value === "MARKETING") return "PERFORMANCE";
  return ["SOCIAL", "PERFORMANCE"].includes(value) ? value : null;
}

function checkDb(result, context) {
  if (!result.error) return result;
  const error = result.error;
  if (context === "creatorRightsInvoice" && ["23514", "22023", "40001"].includes(error.code)) {
    throw new CreatorError(error.message || "Approved AD Rights invoice sets are immutable", 409);
  }
  if (error.code === "P0002") throw new CreatorError("Creator not found", 404);
  if (error.code === "23505") {
    if (context === "creatorAccount") throw new CreatorError("This Instagram account is already linked to a creator.", 409);
    if (context === "createProfile") throw new CreatorError("This creator profile already exists. Open it from Creator Dashboard or create work for that creator.", 409);
    if (context === "create") throw new CreatorError("This Instagram username already exists. Apply allow_repeat_influencer_campaigns.sql.tmp in Supabase to save a new campaign for this creator.", 409);
    throw new CreatorError("This Instagram username already exists", 409);
  }
  if (error.code === "23503") throw new CreatorError(context === "followup" ? "Creator not found" : "Assigned team member not found", context === "followup" ? 404 : 400);
  if (["42P01", "42703", "42883", "PGRST202", "PGRST204", "PGRST205"].includes(error.code)) {
    if (context === "creatorAccounts") {
      throw new CreatorError("Creator account storage is not ready. Apply backend/sql/creator_v2/001_creator_identity_accounts.sql before managing multiple Instagram accounts.", 503);
    }
    if (context === "creatorExecution") {
      throw new CreatorError("Work-scoped Execution is not ready. Apply backend/sql/creator_v2/010_creator_execution_dispatch.sql before using it.", 503);
    }
    if (context === "creatorContent") {
      throw new CreatorError("Content delivery is not ready. Apply backend/sql/creator_v2/011_creator_content_delivery.sql before using it.", 503);
    }
    if (context === "metrics") {
      throw new CreatorError("Creator metrics storage is not ready. Apply the creator metrics Supabase SQL before saving.", 503);
    }
    if (context === "quotation") {
      throw new CreatorError("Quotation decisions are not ready. Apply the quotation-status Supabase SQL before saving.", 503);
    }
    if (context === "founderPrice") {
      throw new CreatorError("Founder price storage is not ready. Apply the founder-price Supabase SQL before saving.", 503);
    }
    if (context === "negotiation") {
      throw new CreatorError("Negotiation history storage is not ready. Apply the creator negotiation Supabase SQL before saving.", 503);
    }
    if (context === "approach") {
      throw new CreatorError("Approach storage is not ready. Apply the Approach Supabase SQL before saving.", 503);
    }
    if (context === "creatorApproach") {
      throw new CreatorError("Work-scoped Approach storage is not ready. Apply creator_v2/009_creator_work_approach.sql after its dependencies.", 503);
    }
    if (context === "workflowNegotiation") {
      throw new CreatorError("Creator workflow Negotiation storage is not ready. Apply the Negotiation columns Supabase SQL before saving.", 503);
    }
    if (["createProfile", "updateProfile", "listProfiles", "createWork", "listWorks", "workAssignment"].includes(context)) {
      throw new CreatorError("Creator workspace schema is incomplete. Confirm creator_profiles_and_works.sql, creator_founder_decision_workflow.sql, and creator_work_assignment_history.sql are applied in Supabase.", 503);
    }
    throw new CreatorError("Creator storage is not ready. Apply the two-table Supabase SQL before saving.", 503);
  }
  if (context === "workAssignment" && error.code === "23514" && /active team member/i.test(error.message || "")) throw new CreatorError("Select an active team member");
  if (["23502", "23514", "22P02", "22003"].includes(error.code)) throw new CreatorError("Invalid creator details");
  console.error("[creators] Database operation failed", {
    code: error.code || "unknown",
    context,
    message: String(error.message || "").slice(0, 500),
    details: String(error.details || "").slice(0, 500),
    hint: String(error.hint || "").slice(0, 300)
  });
  const diagnosticCode = String(error.code || "DB_ERROR").replace(/[^A-Z0-9_]/gi, "").slice(0, 24);
  throw new CreatorError(`Could not save or load creators. Error code ${diagnosticCode}.`, 500);
}

async function resolveCreatorDocumentStorage(db, storageBucket, storagePath, context) {
  if (!storageBucket || !storagePath) throw new CreatorError("Creator document storage reference is incomplete", 404);
  let sourceBucket = storageBucket;
  let sourcePath = storagePath;
  const normalizedAlias = checkDb(await db.from("creator_document_path_aliases")
    .select("canonical_bucket, canonical_path")
    .eq("source_bucket", storageBucket).eq("source_path", storagePath).maybeSingle(), context);
  if (normalizedAlias.data?.canonical_bucket && normalizedAlias.data?.canonical_path) {
    return { storage_bucket: normalizedAlias.data.canonical_bucket, storage_path: normalizedAlias.data.canonical_path };
  }
  if (storageBucket === "creator-private-documents") {
    return { storage_bucket: storageBucket, storage_path: storagePath };
  }
  const aliasResult = checkDb(await db.from("creator_legacy_document_copy_aliases")
    .select("canonical_source_bucket, canonical_source_path")
    .eq("source_bucket", storageBucket).eq("source_path", storagePath).maybeSingle(), context);
  if (aliasResult.data?.canonical_source_bucket && aliasResult.data?.canonical_source_path) {
    sourceBucket = aliasResult.data.canonical_source_bucket;
    sourcePath = aliasResult.data.canonical_source_path;
  }
  const result = checkDb(await db.from("creator_legacy_document_copies")
    .select("target_bucket, target_path, verified_at")
    .eq("source_bucket", sourceBucket).eq("source_path", sourcePath).maybeSingle(), context);
  const copy = result.data;
  if (!copy?.verified_at || copy.target_bucket !== "creator-private-documents" || !copy.target_path) {
    throw new CreatorError("A verified private copy of this Creator document is unavailable", 404);
  }
  const copiedPathAlias = checkDb(await db.from("creator_document_path_aliases")
    .select("canonical_bucket, canonical_path")
    .eq("source_bucket", copy.target_bucket).eq("source_path", copy.target_path).maybeSingle(), context);
  if (copiedPathAlias.data?.canonical_bucket && copiedPathAlias.data?.canonical_path) {
    return { storage_bucket: copiedPathAlias.data.canonical_bucket, storage_path: copiedPathAlias.data.canonical_path };
  }
  return { storage_bucket: copy.target_bucket, storage_path: copy.target_path };
}

async function getLegacyCreatorSnapshot(db, id, context) {
  const result = checkDb(await db.from("creator_legacy_latest_source_snapshot")
    .select("source_id, event_kind, source_row")
    .eq("source_table", "influencers")
    .eq("source_id", id)
    .maybeSingle(), context);
  if (!result.data || result.data.event_kind === "deleted" || !result.data.source_row) {
    throw new CreatorError("Creator not found", 404);
  }
  return { ...result.data.source_row, id: result.data.source_id };
}

async function createCreatorProfile(db, body, actorId) {
  const input = objectInput(body, "Profile");
  const recorderId = actorId ? creatorId(actorId) : null;
  const finderId = text(input.found_by_employee_id, "Creator finder", 36, true);
  if (!recorderId) throw new CreatorError("Recorder identity is required", 403);
  if (!finderId || !UUID.test(finderId)) throw new CreatorError("Select who found this creator");
  const employeeRows = checkDb(await db.from("employee_users").select("id, is_active")
    .in("id", [...new Set([recorderId, finderId])]), "assignee").data || [];
  const employeesById = new Map(employeeRows.map(employee => [employee.id, employee]));
  if (!employeesById.get(recorderId)?.is_active) throw new CreatorError("An active recorder is required", 403);
  if (!employeesById.get(finderId)?.is_active) throw new CreatorError("Select an active employee who found the creator");
  const normalized = normalizeProfile({
    ...input,
    previously_worked: typeof input.previously_worked === "boolean" ? input.previously_worked : false,
    relationship_status: input.relationship_status || "not_worked_yet"
  }, { allowBlankName: true });
  const duplicate = checkDb(await db.from("creator_profiles").select("id, name, instagram_username")
    .eq("instagram_username", normalized.instagram_username)
    .is("archived_at", null).is("merged_into_creator_profile_id", null).maybeSingle(), "createProfile");
  if (duplicate.data) throw new CreatorError(`This creator already exists: ${duplicate.data.name || "Creator"} (@${duplicate.data.instagram_username}). Open the existing profile.`, 409);
  const profile = {
    name: normalized.name,
    instagram_profile_url: normalized.instagram_profile_url,
    instagram_username: normalized.instagram_username,
    contact_number: normalized.contact_number,
    email: normalized.email,
    manager_contact_number: normalized.manager_contact_number,
    manager_email: normalized.manager_email,
    city: normalized.city,
    content_categories: normalized.content_categories,
    content_language: normalized.content_language,
    found_by_employee_id: finderId,
    recorded_by_employee_id: recorderId,
    followers_count: normalized.followers_count,
    highest_reel_views: normalized.highest_reel_views,
    audience_location: normalized.audience_location,
    previously_worked: normalized.previously_worked,
    relationship_status: normalized.relationship_status,
    updated_at: new Date().toISOString()
  };
  if (Object.hasOwn(normalized, "creator_team")) profile.creator_team = normalized.creator_team;
  if (Object.hasOwn(normalized, "total_amount_spent")) {
    profile.total_amount_spent = normalized.total_amount_spent;
    profile.ads_running_currently = normalized.ads_running_currently;
  }
  const result = await db.from("creator_profiles").insert(profile).select(CREATOR_PROFILE_COLUMNS).single();
  if (result.error?.code === "23505") {
    const existing = checkDb(await db.from("creator_profiles").select("id, name, instagram_username")
      .eq("instagram_username", normalized.instagram_username).is("archived_at", null)
      .is("merged_into_creator_profile_id", null).maybeSingle(), "createProfile").data;
    if (existing) throw new CreatorError(`This creator already exists: ${existing.name || "Creator"} (@${existing.instagram_username}). Open the existing profile.`, 409);
  }
  return checkDb(result, "createProfile").data;
}

async function updateCreatorProfile(db, id, body) {
  creatorId(id);
  const profileOwner = checkDb(await db.from("creator_profiles").select("id, merged_into_creator_profile_id, archived_at")
    .eq("id", id).maybeSingle(), "updateProfile");
  if (!profileOwner.data) throw new CreatorError("Creator not found", 404);
  if (profileOwner.data.merged_into_creator_profile_id) {
    throw new CreatorError("Edit the canonical creator profile instead", 409);
  }
  if (profileOwner.data.archived_at) throw new CreatorError("Archived creator profiles cannot be edited", 409);
  const input = objectInput(body, "Profile");
  const normalized = normalizeProfile({
    ...input,
    previously_worked: typeof input.previously_worked === "boolean" ? input.previously_worked : false,
    relationship_status: input.relationship_status || "not_worked_yet"
  }, { allowBlankName: true });
  const duplicate = checkDb(await db.from("creator_profiles").select("id, name, instagram_username")
    .eq("instagram_username", normalized.instagram_username).neq("id", id)
    .is("archived_at", null).is("merged_into_creator_profile_id", null).maybeSingle(), "updateProfile");
  if (duplicate.data) throw new CreatorError(`This creator already exists: ${duplicate.data.name || "Creator"} (@${duplicate.data.instagram_username}). Open the existing profile.`, 409);
  const profile = {
    name: normalized.name,
    instagram_profile_url: normalized.instagram_profile_url,
    instagram_username: normalized.instagram_username,
    contact_number: normalized.contact_number,
    email: normalized.email,
    manager_contact_number: normalized.manager_contact_number,
    manager_email: normalized.manager_email,
    city: normalized.city,
    content_categories: normalized.content_categories,
    content_language: normalized.content_language,
    followers_count: normalized.followers_count,
    highest_reel_views: normalized.highest_reel_views,
    audience_location: normalized.audience_location,
    previously_worked: normalized.previously_worked,
    relationship_status: normalized.relationship_status,
    updated_at: new Date().toISOString()
  };
  if (Object.hasOwn(normalized, "creator_team")) profile.creator_team = normalized.creator_team;
  const result = checkDb(await db.from("creator_profiles").update(profile).eq("id", id).select("id").maybeSingle(), "updateProfile");
  if (!result.data) throw new CreatorError("Creator not found", 404);
  return { id, ...profile };
}

async function updateCreatorProfileRelationshipStatus(db, id, value) {
  creatorId(id);
  const status = text(value, "Creator relationship status", 40, true);
  if (!["not_worked_yet", "currently_working", "previously_worked"].includes(status)) {
    throw new CreatorError("Invalid creator relationship status");
  }
  const result = checkDb(await db.from("creator_profiles").update({
    relationship_status: status,
    updated_at: new Date().toISOString()
  }).eq("id", id).is("merged_into_creator_profile_id", null).is("archived_at", null)
    .select("id, relationship_status").maybeSingle(), "updateProfileRelationshipStatus");
  if (!result.data) throw new CreatorError("Active creator profile not found", 404);
  return result.data;
}

async function mergeCreatorProfiles(db, sourceId, targetId, actorId = null) {
  creatorId(sourceId);
  creatorId(targetId);
  const actor = actorId ? creatorId(actorId) : null;
  if (sourceId === targetId) throw new CreatorError("Choose two different creator profiles");
  const result = await db.rpc("merge_creator_profiles", {
    p_source_creator_profile_id: sourceId,
    p_target_creator_profile_id: targetId,
    p_merged_by: actor
  });
  if (result.error?.code === "P0002") throw new CreatorError(result.error.message || "Creator profile not found", 404);
  if (["23514", "22023"].includes(result.error?.code)) throw new CreatorError(result.error.message || "These creator profiles cannot be merged", 409);
  return checkDb(result, "mergeCreatorProfiles").data;
}

async function listCreatorProfiles(db, query = {}) {
  const { offset, limit } = pageOptions(query);
  const assignmentOptionsOnly = /^(?:1|true)$/i.test(String(query.assignmentOptions || ""));
  const profileColumns = assignmentOptionsOnly
    ? "id, name, instagram_username, instagram_profile_url, creator_team, assigned_team_member_id, archived_at, created_at, merged_into_creator_profile_id"
    : CREATOR_PROFILE_COLUMNS;
  let profileQuery = db.from("creator_profiles").select(profileColumns, { count: "exact" })
    .is("merged_into_creator_profile_id", null);
  if (Array.isArray(query._creatorProfileIds)) {
    if (!query._creatorProfileIds.length) return { data: [], total: 0, hasMore: false };
    profileQuery = profileQuery.in("id", query._creatorProfileIds);
  }
  const search = assignmentOptionsOnly ? String(query.search || "").trim().replace(/[^\p{L}\p{N} @._-]/gu, "").slice(0, 80) : "";
  if (search) {
    const term = search.replace(/[%_*]/g, "");
    if (term) profileQuery = profileQuery.or(`name.ilike.*${term}*,instagram_username.ilike.*${term}*`);
  }
  if (!/^(?:1|true)$/i.test(String(query.includeArchived || ""))) profileQuery = profileQuery.is("archived_at", null);
  const result = checkDb(await profileQuery
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + limit - 1), "listProfiles");
  const profiles = result.data || [];
  const ids = profiles.map(profile => profile.id);
  const mergedProfilesResult = ids.length
    ? checkDb(await db.from("creator_profiles").select("id, merged_into_creator_profile_id")
      .in("merged_into_creator_profile_id", ids), "listProfiles")
    : { data: [] };
  const identityIds = [...new Set([...ids, ...(mergedProfilesResult.data || []).map(profile => profile.id)])];
  const canonicalById = new Map(ids.map(id => [id, id]));
  for (const profile of mergedProfilesResult.data || []) canonicalById.set(profile.id, profile.merged_into_creator_profile_id);
  const accountRows = identityIds.length ? await listCreatorAccountsForProfiles(db, identityIds) : [];
  const accountsByProfile = new Map();
  for (const account of accountRows) {
    const canonicalId = canonicalById.get(account.creator_profile_id) || account.creator_profile_id;
    if (!accountsByProfile.has(canonicalId)) accountsByProfile.set(canonicalId, []);
    accountsByProfile.get(canonicalId).push(account.creator_profile_id === canonicalId
      ? account : { ...account, is_primary: false, primary_for_merged_profile: account.is_primary });
  }
  const profilesWithAccounts = profiles.map(profile => ({
    ...profile,
    instagram_accounts: accountsByProfile.get(canonicalById.get(profile.id) || profile.id) || [{
      id: null, creator_profile_id: profile.id, instagram_username: profile.instagram_username,
      instagram_profile_url: profile.instagram_profile_url, followers_count: profile.followers_count,
      is_primary: true, legacy_projection: true
    }]
  }));
  if (assignmentOptionsOnly) {
    return {
      data: profilesWithAccounts.map(profile => ({
        id: profile.id,
        name: profile.name,
        instagram_username: profile.instagram_username,
        instagram_profile_url: profile.instagram_profile_url,
        creator_team: profile.creator_team,
        assigned_team_member_id: profile.assigned_team_member_id,
        archived_at: profile.archived_at,
        instagram_accounts: profile.instagram_accounts
      })),
      total: result.count || 0,
      hasMore: offset + profiles.length < (result.count || 0)
    };
  }
  if (query.summary === "1" || query.summary === "true") {
    const summaryWorks = identityIds.length
      ? checkDb(await db.from("creator_works").select("id, creator_profile_id, creator_team, work_number, legacy_influencer_id, is_historical, assigned_team_member_id, title, work_status, creator_settlement_status, accepted_offer_id, negotiation_started, founder_decision, founder_decision_type, founder_decision_by, founder_decision_at, founder_offer_price, team_response_status, team_counter_price, work_data, archived_at, created_at")
        .in("creator_profile_id", identityIds).order("created_at", { ascending: false }).order("id", { ascending: false }), "listProfiles")
      : { data: [] };
    const summarySnapshots = await listLatestCreatorLegacySnapshots(
      db, (summaryWorks.data || []).map(work => work.legacy_influencer_id), "listProfiles"
    );
    const summaryContentStatusesResult = summaryWorks.data?.length
      ? checkDb(await db.from("creator_work_content_status")
        .select("creator_work_id, required_units, delivered_units, content_status, unknown_history_units")
        .in("creator_work_id", summaryWorks.data.map(work => work.id)), "listProfiles")
      : { data: [] };
    const summaryContentStatuses = new Map((summaryContentStatusesResult.data || [])
      .map(status => [status.creator_work_id, status]));
    const worksByProfile = new Map();
    for (const storedWork of summaryWorks.data || []) {
      const sourceSnapshot = summarySnapshots.get(storedWork.legacy_influencer_id)
        || (storedWork.work_data && typeof storedWork.work_data === "object" ? storedWork.work_data : {});
      const work = { ...storedWork, work_data: sourceSnapshot,
        content_status: summaryContentStatuses.get(storedWork.id) || null,
        work_status: creatorWorkStatus(storedWork, sourceSnapshot) };
      const canonicalId = canonicalById.get(work.creator_profile_id) || work.creator_profile_id;
      if (!worksByProfile.has(canonicalId)) worksByProfile.set(canonicalId, []);
      worksByProfile.get(canonicalId).push(work);
    }
    const data = profilesWithAccounts.filter(profile => !profile.merged_into_creator_profile_id).map(profile => {
      const works = worksByProfile.get(profile.id) || [];
      const currentWorks = works.map(work => ({ ...work, creator_team: creatorWorkTeam(work), work_status: creatorWorkStatus(work) }));
      const activeWorks = currentWorks.filter(creatorWorkIsActiveForRelationship);
      const workSummaries = currentWorks.map(work => {
        const data = work.work_data && typeof work.work_data === "object" ? work.work_data : {};
        return {
          id: work.id,
          is_historical: Boolean(work.is_historical),
          archived_at: work.archived_at,
          legacy_influencer_id: work.legacy_influencer_id,
          assigned_team_member_id: work.assigned_team_member_id,
          creator_team: work.creator_team,
          work_number: work.work_number,
          title: work.title,
          work_status: work.work_status,
          content_status: work.content_status,
          creator_settlement_status: work.creator_settlement_status,
          created_at: work.created_at,
          founder_decision: work.founder_decision,
          founder_decision_type: work.founder_decision_type,
          founder_offer_price: work.founder_offer_price,
          team_response_status: work.team_response_status,
          team_counter_price: work.team_counter_price,
          original_quote: data.quotation ?? data.first_quote ?? null,
          negotiated_rate: data.accepted_quotation_price ?? data.negotiated_rate ?? null,
          execution_date: data.execution_date ?? data.execution_saved_at ?? null,
          payment_recorded: Boolean(data.payment_invoice_path),
          payment_done_at: data.payment_done_at || null
        };
      });
      return {
        ...profile,
        creator_teams: [...new Set(currentWorks.map(work => work.creator_team).filter(Boolean))],
        work_count: works.length,
        works: workSummaries,
        latest_work: workSummaries[0] || null,
        latest_active_work: workSummaries.find(creatorWorkIsActiveForRelationship) || null,
        has_active_work: activeWorks.length > 0,
        active_work_count: activeWorks.length,
        relationship_status: creatorRelationshipStatus(profile, currentWorks)
      };
    });
    return {
      data: await addCreatorAssigneeNames(db, data),
      total: result.count || 0,
      hasMore: offset + profiles.length < (result.count || 0)
    };
  }
  const worksResult = identityIds.length
    ? checkDb(await db.from("creator_works").select("id, creator_profile_id, creator_team, title, work_status, is_historical, creator_settlement_status, accepted_offer_id, negotiation_started, founder_decision, founder_decision_type, founder_offer_price, team_response_status, team_counter_price, legacy_influencer_id, work_data, archived_at, created_at, updated_at")
      .in("creator_profile_id", identityIds).order("created_at", { ascending: false }), "listProfiles")
    : { data: [] };
  const latestSnapshots = await listLatestCreatorLegacySnapshots(
    db, (worksResult.data || []).map(work => work.legacy_influencer_id), "listProfiles"
  );
  const contentStatusesResult = worksResult.data?.length
    ? checkDb(await db.from("creator_work_content_status")
      .select("creator_work_id, required_units, delivered_units, content_status, unknown_history_units")
      .in("creator_work_id", worksResult.data.map(work => work.id)), "listProfiles")
    : { data: [] };
  const contentStatuses = new Map((contentStatusesResult.data || [])
    .map(status => [status.creator_work_id, status]));
  const worksByProfile = new Map();
  for (const storedWork of worksResult.data || []) {
    const sourceSnapshot = latestSnapshots.get(storedWork.legacy_influencer_id)
      || (storedWork.work_data && typeof storedWork.work_data === "object" ? storedWork.work_data : {});
    const work = { ...storedWork, work_data: sourceSnapshot,
      content_status: contentStatuses.get(storedWork.id) || null,
      work_status: creatorWorkStatus(storedWork, sourceSnapshot) };
    const canonicalId = canonicalById.get(work.creator_profile_id) || work.creator_profile_id;
    if (!worksByProfile.has(canonicalId)) worksByProfile.set(canonicalId, []);
    worksByProfile.get(canonicalId).push(work);
  }
  return {
    data: await addCreatorAssigneeNames(db, profilesWithAccounts.filter(profile => !profile.merged_into_creator_profile_id).map(profile => {
      const works = worksByProfile.get(profile.id) || [];
      const activeWorkCount = works.filter(creatorWorkIsActiveForRelationship).length;
      const hasActiveWork = activeWorkCount > 0;
      const relationshipStatus = creatorRelationshipStatus(profile, works);
      return {
        ...profile, works,
        creator_teams: [...new Set(works.map(work => creatorWorkTeam(work)).filter(Boolean))],
        latest_work: works[0] || null, has_active_work: hasActiveWork, active_work_count: activeWorkCount, relationship_status: relationshipStatus
      };
    })),
    total: result.count || 0,
    hasMore: offset + profiles.length < (result.count || 0)
  };
}

async function getCreatorProfile(db, id) {
  creatorId(id);
  let result = checkDb(await db.from("creator_profiles").select(CREATOR_PROFILE_COLUMNS).eq("id", id).maybeSingle(), "listProfiles");
  if (!result.data) throw new CreatorError("Creator not found", 404);
  if (result.data.merged_into_creator_profile_id) {
    result = checkDb(await db.from("creator_profiles").select(CREATOR_PROFILE_COLUMNS)
      .eq("id", result.data.merged_into_creator_profile_id).maybeSingle(), "listProfiles");
    if (!result.data) throw new CreatorError("Merged creator profile target not found", 409);
  }
  const identityIds = await getCreatorIdentityProfileIds(db, result.data.id);
  const accounts = await listCreatorAccountsForProfiles(db, identityIds);
  if (accounts.length === 0) accounts.push({
    id: null, creator_profile_id: result.data.id, instagram_username: result.data.instagram_username,
    instagram_profile_url: result.data.instagram_profile_url, followers_count: result.data.followers_count,
    is_primary: true, legacy_projection: true
  });
  const canonicalId = result.data.id;
  const projectedAccounts = accounts.map(account => account.creator_profile_id === canonicalId
    ? account : { ...account, is_primary: false, primary_for_merged_profile: account.is_primary });
  const archiveEvents = result.data.archived_at
    ? checkDb(await db.from("creator_profile_events").select("id, event_kind, changed_by, occurred_at, snapshot, reason")
      .eq("creator_profile_id", canonicalId).order("occurred_at", { ascending: true }), "creatorProfileHistory").data || []
    : [];
  const archiveActorIds = [...new Set(archiveEvents.map(event => event.changed_by).filter(Boolean))];
  const archiveActors = archiveActorIds.length
    ? checkDb(await db.from("employee_users").select("id, employee_name").in("id", archiveActorIds), "creatorProfileHistory").data || []
    : [];
  const archiveActorNames = new Map(archiveActors.map(actor => [actor.id, actor.employee_name]));
  return (await addCreatorAssigneeNames(db, [{ ...result.data, instagram_accounts: projectedAccounts,
    archive_history: archiveEvents.map(event => ({ ...event, changed_by_name: archiveActorNames.get(event.changed_by) || "Former team member" })) }]))[0];
}

async function resolveCreatorProfileIdForLegacyInfluencer(db, legacyInfluencerId) {
  const sourceId = creatorId(legacyInfluencerId);
  const rows = checkDb(await db.from("creator_works").select("creator_profile_id")
    .eq("legacy_influencer_id", sourceId), "legacyCreatorProfileLookup").data || [];
  const profileIds = [...new Set(rows.map(row => row.creator_profile_id).filter(Boolean))];
  if (!profileIds.length) throw new CreatorError("This legacy Creator record has no normalized work profile link", 404);
  if (profileIds.length !== 1) throw new CreatorError("This legacy Creator record links to multiple profiles; open the Creator List to choose the correct profile", 409);
  return profileIds[0];
}

async function listCreatorAccountsForProfiles(db, profileIds) {
  const result = await db.from("creator_accounts")
    .select("id, creator_profile_id, instagram_username, instagram_profile_url, followers_count, is_primary, created_at, updated_at")
    .in("creator_profile_id", profileIds).order("is_primary", { ascending: false }).order("created_at", { ascending: true });
  if (result.error && ["42P01", "42703", "PGRST202", "PGRST204", "PGRST205"].includes(result.error.code)) return [];
  return checkDb(result, "creatorAccounts").data || [];
}

async function listCreatorAccounts(db, profileId) {
  creatorId(profileId);
  const identityIds = await getCreatorIdentityProfileIds(db, profileId);
  const canonicalId = identityIds[0];
  const result = checkDb(await db.from("creator_accounts")
    .select("id, creator_profile_id, instagram_username, instagram_profile_url, followers_count, is_primary, created_at, updated_at")
    .in("creator_profile_id", identityIds).order("is_primary", { ascending: false }).order("created_at", { ascending: true }), "creatorAccounts");
  return (result.data || []).map(account => account.creator_profile_id === canonicalId
    ? account : { ...account, is_primary: false, primary_for_merged_profile: account.is_primary });
}

async function getCreatorIdentityProfileIds(db, profileId) {
  creatorId(profileId);
  const profile = checkDb(await db.from("creator_profiles").select("id, merged_into_creator_profile_id")
    .eq("id", profileId).maybeSingle(), "creatorAccounts").data;
  if (!profile) throw new CreatorError("Creator not found", 404);
  const canonicalId = profile.merged_into_creator_profile_id || profile.id;
  const aliases = checkDb(await db.from("creator_profiles").select("id")
    .in("merged_into_creator_profile_id", [canonicalId]), "creatorAccounts").data || [];
  return [...new Set([canonicalId, ...aliases.map(row => row.id)])];
}

async function addCreatorAccount(db, profileId, value) {
  creatorId(profileId);
  const account = normalizeCreatorAccount(value);
  const owner = checkDb(await db.from("creator_profiles").select("id, archived_at, merged_into_creator_profile_id")
    .eq("id", profileId).maybeSingle(), "creatorAccounts");
  if (!owner.data) throw new CreatorError("Creator not found", 404);
  if (owner.data.archived_at) throw new CreatorError("Archived creator profiles cannot have accounts added", 409);
  if (owner.data.merged_into_creator_profile_id) throw new CreatorError("Add accounts to the canonical creator profile", 409);
  try {
    const saved = checkDb(await db.from("creator_accounts").insert({
      creator_profile_id: profileId,
      ...account,
      is_primary: false
    }).select("id, creator_profile_id, instagram_username, instagram_profile_url, followers_count, is_primary, created_at, updated_at").single(), "creatorAccount");
    return saved.data;
  } catch (error) {
    if (error.status !== 409) throw error;
    const existing = checkDb(await db.from("creator_accounts")
      .select("id, creator_profile_id, instagram_username, instagram_profile_url, followers_count, is_primary, created_at, updated_at, released_at")
      .eq("instagram_username", account.instagram_username).is("released_at", null).maybeSingle(), "creatorAccounts").data;
    if (existing?.creator_profile_id === profileId) return existing;
    throw error;
  }
}

async function setCreatorPrimaryAccount(db, profileId, accountId) {
  creatorId(profileId);
  creatorId(accountId);
  const result = checkDb(await db.from("creator_accounts")
    .select("id, creator_profile_id, instagram_username, instagram_profile_url, followers_count")
    .eq("id", accountId).eq("creator_profile_id", profileId).maybeSingle(), "creatorAccounts");
  if (!result.data) throw new CreatorError("Instagram account not found for this creator", 404);
  const primaryProfileUpdate = {
    instagram_username: result.data.instagram_username,
    instagram_profile_url: result.data.instagram_profile_url,
    updated_at: new Date().toISOString()
  };
  if (result.data.followers_count !== null) primaryProfileUpdate.followers_count = result.data.followers_count;
  const saved = checkDb(await db.from("creator_profiles").update(primaryProfileUpdate).eq("id", profileId).select("id").maybeSingle(), "creatorAccounts");
  if (!saved.data) throw new CreatorError("Creator not found", 404);
  return listCreatorAccounts(db, profileId);
}

async function createCreatorWork(db, profileId, body, actorId) {
  creatorId(profileId);
  const input = objectInput(body, "Work");
  const title = text(input.title, "Work title", 160, true);
  const brief = text(input.brief, "Work brief", 4000);
  // New work rows use normalized Creator tables and do not create a legacy campaign row.
  const result = checkDb(await db.rpc("create_creator_work_native", {
    p_creator_profile_id: profileId,
    p_title: title,
    p_brief: brief,
    p_created_by: actorId || null
  }), "createWork");
  return result.data;
}

async function createCreatorBrief(db, body, actorId = null) {
  const input = objectInput(body, "Work brief");
  const title = text(input.title, "Work title", 160, true);
  const brief = text(input.brief, "Work brief", 4000);
  const deadlineDate = dateOnly(input.deadline_date, "Work deadline");
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Creator identity is required to record this brief", 403);
  const result = checkDb(await db.rpc("create_creator_brief_with_deadline", {
    p_title: title,
    p_brief: brief,
    p_deadline_date: deadlineDate,
    p_created_by: actor
  }), "createWorkBrief");
  return result.data;
}

async function assignCreatorToWork(db, workId, body, actorId = null) {
  creatorId(workId);
  const actor = actorId ? creatorId(actorId) : null;
  const input = objectInput(body, "Creator assignment");
  const creatorProfileId = creatorId(text(input.creator_profile_id, "Creator profile ID", 36, true));
  const creatorAccountId = input.creator_account_id ? creatorId(input.creator_account_id) : null;
  const team = text(input.creator_team, "Work team", 20, true)?.toUpperCase();
  if (!["SOCIAL", "PERFORMANCE"].includes(team)) throw new CreatorError("Choose Social or Performance for this work");
  const result = await db.rpc("assign_creator_to_work_native", {
    p_creator_work_id: workId,
    p_creator_profile_id: creatorProfileId,
    p_creator_account_id: creatorAccountId,
    p_creator_team: team,
    p_assigned_by: actor
  });
  if (result.error?.code === "P0002") throw new CreatorError(result.error.message || "Creator or work not found", 404);
  if (["23514", "22023"].includes(result.error?.code)) throw new CreatorError(result.error.message || "Creator cannot be assigned to this work", 409);
  return checkDb(result, "assignCreatorToWork").data;
}

async function reassignCreatorWork(db, id, value, actorId) {
  creatorId(id);
  const input = objectInput(value, "Work assignment");
  const assigneeId = input.assigned_team_member_id == null || input.assigned_team_member_id === ""
    ? null : creatorId(input.assigned_team_member_id);
  const actor = actorId ? creatorId(actorId) : null;
  if (assigneeId) {
    const assignee = checkDb(await db.from("employee_users").select("id, designation")
      .eq("id", assigneeId).eq("is_active", true).maybeSingle(), "assignee");
    if (!isEligibleCreatorWorkAssignee(assignee.data)) {
      throw new CreatorError("Choose an active Social, Performance, or Influencer Marketing team member");
    }
  }
  const result = await db.rpc("reassign_creator_work", {
    p_creator_work_id: id,
    p_assigned_team_member_id: assigneeId,
    p_assigned_by: actor
  });
  if (result.error?.code === "23514" && /active team member/i.test(result.error.message || "")) throw new CreatorError("Select an active team member");
  checkDb(result, "workAssignment");
  return result.data;
}

function isEligibleCreatorWorkAssignee(employee) {
  const designation = String(employee?.designation || "").trim().toLocaleLowerCase();
  return designation === "social" || designation === "performance" || designation === "influencer marketing";
}

async function listCreatorWorks(db, profileId) {
  creatorId(profileId);
  const identityIds = await getCreatorIdentityProfileIds(db, profileId);
  const result = checkDb(await db.from("creator_works").select("*")
    .in("creator_profile_id", identityIds).order("created_at", { ascending: false }), "listWorks");
  const works = result.data || [];
  const latestSnapshots = await listLatestCreatorLegacySnapshots(
    db, works.map(work => work.legacy_influencer_id), "listWorks"
  );
  return works.map(work => {
    const sourceSnapshot = latestSnapshots.get(work.legacy_influencer_id)
      || (work.work_data && typeof work.work_data === "object" ? work.work_data : {});
    const status = creatorWorkStatus(work, sourceSnapshot);
    return {
      ...work,
      work_data: sourceSnapshot,
      work_status: status,
      rejection_reason: sourceSnapshot.rejection_reason || work.rejection_reason || null,
      rejected_at: sourceSnapshot.rejected_at || work.rejected_at || null,
      rejection_source: sourceSnapshot.rejection_source || work.rejection_source || null
    };
  });
}

async function listCreatorWorkDirectory(db, query = {}, actorId = null) {
  const { offset, limit } = pageOptions(query);
  const includeDetails = ["1", "true"].includes(String(query.includeDetails || "").toLowerCase());
  let workQuery = db.from("creator_works")
    .select("id, creator_profile_id, creator_account_id, creator_team, work_number, title, work_brief, deadline_date, status_changed_at, work_status, creator_settlement_status, accepted_offer_id, accepted_deal_id, negotiation_started, assigned_team_member_id, is_on_hold, hold_set_at, hold_set_by, hold_released_at, hold_released_by, founder_decision, founder_decision_type, founder_decision_by, founder_decision_at, founder_offer_price, founder_decision_note, team_response_status, team_response_by, team_response_at, team_counter_price, team_response_note, legacy_influencer_id, work_data, created_at, updated_at, archived_at, archived_by, archive_reason", { count: "exact" });
  if (!/^(?:1|true)$/i.test(String(query.includeArchived || ""))) workQuery = workQuery.is("archived_at", null);
  const result = checkDb(await workQuery
    .order("created_at", { ascending: false }).range(offset, offset + limit - 1), "listWorks");
  const works = result.data || [];
  const unreadPromise = (async () => {
    const unreadWorkIds = new Map();
    if (!actorId || !works.length) return unreadWorkIds;
    const ids = works.map(work => work.id);
    const [intervalResult, noticeResult] = await Promise.all([
      db.from("creator_work_assignment_history").select("id, creator_work_id")
        .in("creator_work_id", ids).eq("assigned_team_member_id", actorId).is("ended_at", null),
      db.from("creator_work_update_notifications").select("id, creator_work_id, assignment_interval_id")
        .eq("recipient_id", actorId).in("creator_work_id", ids).is("seen_at", null)
    ]);
    const intervals = checkDb(intervalResult, "workUpdateCues").data || [];
    if (intervals.length) {
      const activeIntervalIds = new Set(intervals.map(row => row.id));
      const notices = checkDb(noticeResult, "workUpdateCues").data || [];
      for (const notice of notices) if (activeIntervalIds.has(notice.assignment_interval_id)) {
        unreadWorkIds.set(notice.creator_work_id, [...(unreadWorkIds.get(notice.creator_work_id) || []), notice.id]);
      }
    }
    return unreadWorkIds;
  })();
  const workProfileIds = [...new Set(works.map(work => work.creator_profile_id).filter(Boolean))];
  const workAccountIds = [...new Set(works.map(work => work.creator_account_id).filter(Boolean))];
  const [unreadWorkIds, legacySnapshots, contentStatusesResult, acceptedDealsResult, profilesResult, accountsResult, assignmentResult] = works.length
    ? await Promise.all([
      unreadPromise,
      listLatestCreatorLegacySnapshots(db, works.map(work => work.legacy_influencer_id), "listWorks"),
      db.from("creator_work_content_status")
        .select("creator_work_id, required_units, delivered_units, content_status, unknown_history_units")
        .in("creator_work_id", works.map(work => work.id)).then(result => checkDb(result, "listWorks")),
      db.from("creator_accepted_deals")
        .select("id, creator_work_id, accepted_offer_id, accepted_total, creator_amount, ad_rights_amount, amount_status, allocation_status, transfer_reconciliation_status, source_kind")
        .in("creator_work_id", works.map(work => work.id)).eq("is_current", true).then(result => checkDb(result, "listWorks")),
      workProfileIds.length ? db.from("creator_profiles").select(includeDetails ? "*" : "id, name, instagram_username, creator_team, assigned_team_member_id, found_by_employee_id, recorded_by_employee_id, merged_into_creator_profile_id, archived_at")
        .in("id", workProfileIds).then(result => checkDb(result, "listWorks")) : Promise.resolve({ data: [] }),
      workAccountIds.length ? db.from("creator_accounts").select("id, creator_profile_id, instagram_username, instagram_profile_url, is_primary")
        .in("id", workAccountIds).then(result => checkDb(result, "creatorAccounts")) : Promise.resolve({ data: [] }),
      includeDetails
        ? db.from("creator_work_assignment_history").select("id, creator_work_id, assigned_team_member_id, assigned_by, assigned_at, ended_at")
          .in("creator_work_id", works.map(work => work.id)).order("assigned_at", { ascending: true }).then(result => checkDb(result, "workAssignment"))
        : Promise.resolve({ data: [] })
    ])
    : [new Map(), new Map(), { data: [] }, { data: [] }, { data: [] }, { data: [] }, { data: [] }];
  const contentStatusesByWork = new Map((contentStatusesResult.data || []).map(status => [status.creator_work_id, status]));
  const acceptedDealsByWork = new Map((acceptedDealsResult.data || []).map(deal => [deal.creator_work_id, deal]));
  const profiles = profilesResult.data || [];
  const mergedToIds = [...new Set(profiles.map(profile => profile.merged_into_creator_profile_id).filter(Boolean))];
  const canonicalProfilesResult = mergedToIds.length
    ? checkDb(await db.from("creator_profiles").select(includeDetails ? "*" : "id, name, instagram_username, creator_team, assigned_team_member_id, found_by_employee_id, recorded_by_employee_id, merged_into_creator_profile_id, archived_at").in("id", mergedToIds), "listWorks")
    : { data: [] };
  const profileRows = [...profiles, ...(canonicalProfilesResult.data || [])];
  const accountRows = accountsResult.data || [];
  const assignmentRows = assignmentResult.data || [];
  const employeeIds = [...new Set([
    ...profileRows.flatMap(profile => [profile.assigned_team_member_id, profile.found_by_employee_id, profile.recorded_by_employee_id]),
    ...works.flatMap(work => [work.assigned_team_member_id, work.team_response_by]),
    ...assignmentRows.flatMap(row => [row.assigned_team_member_id, row.assigned_by])
  ].filter(Boolean))];
  const employeeRows = employeeIds.length
    ? checkDb(await db.from("employee_users").select("id, employee_name").in("id", employeeIds), "assignee").data || []
    : [];
  const employeeNames = new Map(employeeRows.map(employee => [employee.id, employee.employee_name]));
  const assignedProfiles = profileRows.map(profile => ({
    ...profile,
    assigned_team_member_name: profile.assigned_team_member_id ? employeeNames.get(profile.assigned_team_member_id) || null : null,
    found_by_employee_name: profile.found_by_employee_id ? employeeNames.get(profile.found_by_employee_id) || "Former team member" : null,
    recorded_by_employee_name: profile.recorded_by_employee_id ? employeeNames.get(profile.recorded_by_employee_id) || "Former team member" : null
  }));
  const profilesById = new Map(assignedProfiles.map(profile => [profile.id, profile]));
  const accountsById = new Map(accountRows.map(account => [account.id, account]));
  const responseNames = employeeNames;
  const historyNames = employeeNames;
  const assignmentsByWork = new Map();
  for (const row of assignmentRows) {
    if (!assignmentsByWork.has(row.creator_work_id)) assignmentsByWork.set(row.creator_work_id, []);
    assignmentsByWork.get(row.creator_work_id).push({
      ...row,
      assigned_team_member_name: row.assigned_team_member_id ? historyNames.get(row.assigned_team_member_id) || "Former team member" : null,
      assigned_by_name: row.assigned_by ? historyNames.get(row.assigned_by) || "Former team member" : null
    });
  }
  return {
    data: works.map(work => ({
      ...work,
      assigned_team_member_name: work.assigned_team_member_id ? employeeNames.get(work.assigned_team_member_id) || null : null,
      found_by_employee_name: work.found_by_employee_id ? employeeNames.get(work.found_by_employee_id) || "Former team member" : null,
      recorded_by_employee_name: work.recorded_by_employee_id ? employeeNames.get(work.recorded_by_employee_id) || "Former team member" : null
    })).map(work => {
      const sourceSnapshot = legacySnapshots.get(work.legacy_influencer_id)
        || (work.work_data && typeof work.work_data === "object" && !Array.isArray(work.work_data) ? work.work_data : {});
      const acceptedDeal = acceptedDealsByWork.get(work.id) || null;
      const { work_data: _workData, ...directoryWork } = work;
      return {
        ...directoryWork,
        has_unread_work_update: unreadWorkIds.has(work.id),
        unread_work_update_ids: unreadWorkIds.get(work.id) || [],
        work_status: creatorWorkStatus(work, sourceSnapshot),
        content_status: contentStatusesByWork.get(work.id) || {
          creator_work_id: work.id, required_units: 0, delivered_units: 0,
          content_status: "deliverables_unknown", unknown_history_units: 0
        },
        accepted_offer_total: acceptedDeal?.accepted_total ?? null,
        accepted_deal: acceptedDeal,
        creator: profilesById.get(profilesById.get(work.creator_profile_id)?.merged_into_creator_profile_id)
          || profilesById.get(work.creator_profile_id) || null,
        creator_account: accountsById.get(work.creator_account_id) || null,
        original_creator_profile_id: work.creator_profile_id,
        negotiation_decision: sourceSnapshot.negotiation_decision
          || (work.founder_decision === "pending" ? "awaiting_founder_confirmation"
            : work.team_response_status === "accepted" ? "team_accepted" : null),
        rejection_reason: sourceSnapshot.rejection_reason || null,
        rejected_at: sourceSnapshot.rejected_at || null,
        rejection_source: sourceSnapshot.rejection_source || null,
        team_response_by_name: work.team_response_by ? responseNames.get(work.team_response_by) || "Former team member" : null,
        ...(includeDetails ? { assignment_history: assignmentsByWork.get(work.id) || [] } : {}),
        work_data: includeDetails ? sourceSnapshot : {
          payment_invoice_path: sourceSnapshot.payment_invoice_path || null,
          payment_done_at: sourceSnapshot.payment_done_at || null,
          execution_saved_at: sourceSnapshot.execution_saved_at || null,
          rejection_reason: sourceSnapshot.rejection_reason || null
        }
      };
    }),
    total: result.count || 0,
    hasMore: offset + works.length < (result.count || 0)
  };
}

async function markCreatorWorkUpdatesSeen(db, workId, actorId, notificationIds) {
  creatorId(workId); creatorId(actorId);
  if (!Array.isArray(notificationIds) || notificationIds.length > 200) throw new CreatorError("Invalid update receipt", 400);
  notificationIds.forEach(creatorId);
  const result = await db.rpc("mark_creator_work_updates_seen", { p_work_id: workId, p_actor_id: actorId, p_notification_ids: notificationIds });
  if (result.error?.code === "42501") throw new CreatorError(result.error.message || "Only the current handler can mark these updates seen", 403);
  return { updated: checkDb(result, "markCreatorWorkUpdatesSeen").data || 0 };
}

async function countCreatorPendingApprovals(db) {
  const kinds = ["PRICE", "AD_RIGHTS", "PAYMENT"];
  const counts = await Promise.all(kinds.map(kind => db.from("creator_approval_requests")
    .select("id", { count: "exact", head: true }).eq("status", "pending").eq("request_kind", kind)));
  return counts.reduce((sum, result) => sum + (checkDb(result, "countCreatorPendingApprovals").count || 0), 0);
}

async function listLatestCreatorLegacySnapshots(db, legacyIds, context, { excludeDeleted = false } = {}) {
  const ids = [...new Set((legacyIds || []).filter(Boolean))];
  if (!ids.length) return new Map();
  const result = checkDb(await db.from("creator_legacy_latest_source_snapshot")
    .select("source_id, event_kind, source_row")
    .eq("source_table", "influencers")
    .in("source_id", ids), context);
  return new Map((result.data || [])
    .filter(row => !excludeDeleted || row.event_kind !== "deleted")
    .map(row => [row.source_id, row.source_row || {}]));
}

async function listCreatorFounderDecisionQueue(db) {
  const result = checkDb(await db.from("creator_works")
    .select("id, creator_profile_id, work_number, legacy_influencer_id, assigned_team_member_id, title, work_status, accepted_offer_id, negotiation_started, founder_decision, founder_decision_type, founder_offer_price, founder_decision_note, team_response_status, team_counter_price, created_at, updated_at")
    .eq("founder_decision", "pending").order("updated_at", { ascending: false }), "listWorks");
  const pendingWorks = result.data || [];
  if (!pendingWorks.length) return [];
  const profileIdsForLatest = [...new Set(pendingWorks.map(work => work.creator_profile_id).filter(Boolean))];
  const pendingProfilesResult = profileIdsForLatest.length
    ? checkDb(await db.from("creator_profiles").select("id, last_work_number, merged_into_creator_profile_id")
      .in("id", profileIdsForLatest), "listWorks")
    : { data: [] };
  const canonicalProfileIds = [...new Set((pendingProfilesResult.data || [])
    .map(profile => profile.merged_into_creator_profile_id || profile.id).filter(Boolean))];
  const [canonicalProfilesResult, mergedProfilesResult] = canonicalProfileIds.length
    ? await Promise.all([
      db.from("creator_profiles").select("id, last_work_number, merged_into_creator_profile_id")
        .in("id", canonicalProfileIds),
      db.from("creator_profiles").select("id, last_work_number, merged_into_creator_profile_id")
        .in("merged_into_creator_profile_id", canonicalProfileIds)
    ])
    : [{ data: [], error: null }, { data: [], error: null }];
  checkDb(canonicalProfilesResult, "listWorks");
  checkDb(mergedProfilesResult, "listWorks");
  const identityProfilesById = new Map([
    ...(pendingProfilesResult.data || []),
    ...(canonicalProfilesResult.data || []),
    ...(mergedProfilesResult.data || [])
  ].map(profile => [profile.id, profile]));
  const identityProfileIds = [...identityProfilesById.keys()];
  const identityWorksResult = identityProfileIds.length
    ? checkDb(await db.from("creator_works")
      .select("id, creator_profile_id, work_number, created_at")
      .in("creator_profile_id", identityProfileIds), "listWorks")
    : { data: [] };
  const latestWorkByCanonicalProfile = new Map();
  for (const work of identityWorksResult.data || []) {
    const profile = identityProfilesById.get(work.creator_profile_id);
    if (!profile || profile.last_work_number !== work.work_number) continue;
    const canonicalId = profile.merged_into_creator_profile_id || profile.id;
    const previous = latestWorkByCanonicalProfile.get(canonicalId);
    if (!previous || String(work.created_at || "") > String(previous.created_at || "")
        || (work.created_at === previous.created_at && String(work.id) > String(previous.id))) {
      latestWorkByCanonicalProfile.set(canonicalId, work);
    }
  }
  const works = pendingWorks.filter(work => {
    const profile = identityProfilesById.get(work.creator_profile_id);
    const canonicalId = profile?.merged_into_creator_profile_id || profile?.id;
    return canonicalId && latestWorkByCanonicalProfile.get(canonicalId)?.id === work.id;
  });
  if (!works.length) return [];
  const assignedWorks = await addCreatorAssigneeNames(db, works);
  const profileIds = [...new Set(works.map(work => work.creator_profile_id))];
  const profilesResult = profileIds.length
    ? checkDb(await db.from("creator_profiles").select("id, name, instagram_username, creator_team, assigned_team_member_id")
      .in("id", profileIds), "listWorks")
    : { data: [] };
  const creators = await addCreatorAssigneeNames(db, profilesResult.data || []);
  const creatorsById = new Map(creators.map(creator => [creator.id, creator]));
  const legacyIds = works.map(work => work.legacy_influencer_id).filter(Boolean);
  const legacySnapshots = await listLatestCreatorLegacySnapshots(db, legacyIds, "listWorks", { excludeDeleted: true });
  const legacyColumns = ["id", "first_quote", "video_total", "ad_rights_total", "quotation", "negotiated_rate", "negotiation_decision", "negotiation_next_action", "accepted_quotation_price", "approach_remarks", "approach_concept_idea", "approach_concept_link", "approach_script_link", "approach_date", "approached_via"];
  return assignedWorks.map(work => {
    const sourceRow = legacySnapshots.get(work.legacy_influencer_id);
    const legacy = sourceRow ? Object.fromEntries(legacyColumns.map(column => [column,
      column === "id" ? work.legacy_influencer_id : sourceRow[column] ?? null
    ])) : null;
    const legacyFounderRequest = legacy?.negotiation_decision === "awaiting_founder_confirmation"
      || legacy?.negotiation_decision === "above_closing_rate";
    return ({
    ...work,
    creator: creatorsById.get(work.creator_profile_id) || null,
    quote: legacy,
    // Explicit requests use the current negotiation rate; the saved work
    // counter can be stale from a previous decision on this work.
    team_counter_price: legacyFounderRequest
      ? legacy?.negotiated_rate ?? legacy?.accepted_quotation_price ?? work.team_counter_price ?? null
      : work.team_counter_price ?? legacy?.accepted_quotation_price ?? legacy?.negotiated_rate ?? null,
    founder_request_reason: legacy?.negotiation_decision === "awaiting_founder_confirmation"
      ? "Ã¢â€šÂ¹15,000+ deal"
      : legacy?.negotiation_decision === "above_closing_rate"
        ? "Above 30% limit"
        : null
    });
  });
}

async function listCreatorApprovalRequests(db, query = {}) {
  const { offset, limit } = pageOptions(query);
  const result = checkDb(await db.from("creator_approval_requests")
    .select("id, creator_work_id, request_kind, target_kind, target_id, requested_by, requested_at, terms_snapshot, revision", { count: "exact" })
    .eq("status", "pending").order("requested_at", { ascending: true }).order("id", { ascending: true })
    .range(offset, offset + limit - 1), "listCreatorApprovalRequests");
  const requests = result.data || [];
  const workIds = [...new Set(requests.map(request => request.creator_work_id))];
  const priceWorkIds = [...new Set(requests.filter(request => request.request_kind === "PRICE")
    .map(request => request.creator_work_id).filter(Boolean))];
  const payableIds = [...new Set(requests.filter(request => request.request_kind === "PAYMENT" && request.target_kind === "PAYABLE")
    .map(request => request.target_id).filter(Boolean))];
  const rightsPurchaseIds = [...new Set(requests.filter(request => request.request_kind === "AD_RIGHTS" && request.target_kind === "RIGHTS_PURCHASE")
    .map(request => request.target_id).filter(Boolean))];
  const [worksResult, offerRows, payableRows, rightsPurchaseRows, rightsInvoiceRows, payableFiles] = workIds.length
    ? await Promise.all([
      db.from("creator_works").select("id, creator_profile_id, work_number, title, creator_team, work_status, assigned_team_member_id")
        .in("id", workIds).then(result => checkDb(result, "listCreatorApprovalRequests")),
      priceWorkIds.length ? db.from("creator_offers")
        .select("id, creator_work_id, round_number, offer_party, content_amount, ad_rights_amount, total_amount, created_at")
        .in("creator_work_id", priceWorkIds).order("round_number", { ascending: true }).order("created_at", { ascending: true })
        .then(result => checkDb(result, "listCreatorApprovalRequests").data || []) : Promise.resolve([]),
      payableIds.length ? db.from("creator_payables").select("id, amount, creator_amount, ad_rights_amount, rights_purchase_id, handler_date, status, created_by, created_at")
        .in("id", payableIds).then(result => checkDb(result, "listCreatorApprovalRequests").data || []) : Promise.resolve([]),
      rightsPurchaseIds.length ? db.from("creator_rights_purchases").select("id, creator_work_id, purchase_kind, monthly_rate, whole_months, total_amount, execution_link, status, created_at")
        .in("id", rightsPurchaseIds).then(result => checkDb(result, "listCreatorApprovalRequests").data || []) : Promise.resolve([]),
      rightsPurchaseIds.length ? db.from("creator_rights_purchase_invoice_files").select("id, rights_purchase_id, file_name, content_type, file_size_bytes")
        .in("rights_purchase_id", rightsPurchaseIds).is("deleted_at", null).then(result => checkDb(result, "listCreatorApprovalRequests").data || []) : Promise.resolve([]),
      payableIds.length ? db.from("creator_payable_invoice_files").select("id, payable_id, file_name, content_type, file_size_bytes")
        .in("payable_id", payableIds).is("deleted_at", null).then(result => checkDb(result, "listCreatorApprovalRequests").data || []) : Promise.resolve([])
    ])
    : [{ data: [] }, [], [], [], [], []];
  const employeeIds = [...new Set((worksResult.data || []).map(work => work.assigned_team_member_id).filter(Boolean))];
  const profileIds = [...new Set((worksResult.data || []).map(work => work.creator_profile_id).filter(Boolean))];
  const [employeeRows, profilesResult] = await Promise.all([
    employeeIds.length
      ? db.from("employee_users").select("id, employee_name").in("id", employeeIds)
        .then(result => checkDb(result, "assignee").data || [])
      : Promise.resolve([]),
    profileIds.length
      ? db.from("creator_profiles").select("id, name, instagram_username, merged_into_creator_profile_id")
        .in("id", profileIds).then(result => checkDb(result, "listCreatorApprovalRequests"))
      : Promise.resolve({ data: [] })
  ]);
  const employeeNames = new Map(employeeRows.map(row => [row.id, row.employee_name]));
  const hydratedWorks = (worksResult.data || []).map(work => ({ ...work,
    assigned_team_member_name: work.assigned_team_member_id ? employeeNames.get(work.assigned_team_member_id) || null : null
  }));
  const worksById = new Map(hydratedWorks.map(work => [work.id, work]));
  const profilesById = new Map((profilesResult.data || []).map(profile => [profile.id, profile]));
  const canonicalIds = [...new Set((profilesResult.data || []).map(profile => profile.merged_into_creator_profile_id).filter(Boolean))]
    .filter(id => !profilesById.has(id));
  if (canonicalIds.length) {
    const canonicalProfiles = checkDb(await db.from("creator_profiles").select("id, name, instagram_username, merged_into_creator_profile_id")
      .in("id", canonicalIds), "listCreatorApprovalRequests").data || [];
    for (const profile of canonicalProfiles) profilesById.set(profile.id, profile);
  }
  const offersByWork = new Map();
  const offersById = new Map();
  for (const offer of offerRows) {
    offersById.set(offer.id, offer);
    if (!offersByWork.has(offer.creator_work_id)) offersByWork.set(offer.creator_work_id, []);
    offersByWork.get(offer.creator_work_id).push(offer);
  }
  const payablesById = new Map(payableRows.map(payable => [payable.id, payable]));
  const rightsPurchaseById = new Map(rightsPurchaseRows.map(purchase => [purchase.id, purchase]));
  const rightsInvoicesByPurchase = new Map();
  for (const file of rightsInvoiceRows) {
    if (!rightsInvoicesByPurchase.has(file.rights_purchase_id)) rightsInvoicesByPurchase.set(file.rights_purchase_id, []);
    rightsInvoicesByPurchase.get(file.rights_purchase_id).push(file);
  }
  const payableFilesById = new Map();
  for (const file of payableFiles) {
    if (!payableFilesById.has(file.payable_id)) payableFilesById.set(file.payable_id, []);
    payableFilesById.get(file.payable_id).push(file);
  }
  return {
    data: requests.map(request => {
      const work = worksById.get(request.creator_work_id) || null;
      const profile = work ? profilesById.get(work.creator_profile_id) || null : null;
      const workOffers = offersByWork.get(request.creator_work_id) || [];
      const requestedOffer = request.target_kind === "OFFER" ? offersById.get(request.target_id) || null : null;
      const creatorOpeningOffer = workOffers.find(offer => offer.offer_party === "CREATOR") || null;
      const creatorOffer = requestedOffer?.offer_party === "CREATOR" ? requestedOffer : creatorOpeningOffer;
      const ourOffer = requestedOffer && ["TEAM", "FOUNDER"].includes(requestedOffer.offer_party)
        ? requestedOffer
        : [...workOffers].reverse().find(offer => ["TEAM", "FOUNDER"].includes(offer.offer_party)
          && (!requestedOffer || offer.round_number < requestedOffer.round_number)) || null;
      return {
        ...request,
        work,
        creator_offer: creatorOffer,
        our_offer: ourOffer,
        payable: payablesById.has(request.target_id) ? {
          ...payablesById.get(request.target_id),
          invoice_files: payableFilesById.get(request.target_id) || []
        } : null,
        rights_purchase: rightsPurchaseById.has(request.target_id) ? {
          ...rightsPurchaseById.get(request.target_id),
          invoice_files: rightsInvoicesByPurchase.get(request.target_id) || []
        } : null,
        creator: profile?.merged_into_creator_profile_id
          ? profilesById.get(profile.merged_into_creator_profile_id) || profile
          : profile
      };
    }),
    total: result.count || 0,
    hasMore: offset + requests.length < (result.count || 0)
  };
}

async function decideCreatorApprovalRequest(db, requestId, value, actorId) {
  creatorId(requestId);
  const input = objectInput(value, "Founder decision");
  const action = text(input.action, "Founder action", 20, true)?.toLowerCase();
  if (!["approved", "rejected", "countered"].includes(action)) throw new CreatorError("Choose approve, reject, or counter");
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Founder identity is required", 403);
  const contentAmount = action === "countered" ? quoteMoney(input.content_amount, "Counter content amount") : null;
  const rightsAmount = action === "countered" && input.ad_rights_amount != null && input.ad_rights_amount !== ""
    ? quoteMoney(input.ad_rights_amount, "Counter AD Rights amount") : null;
  if (action === "countered" && contentAmount === null) throw new CreatorError("Enter a content amount for the counter-offer");
  const reason = text(input.reason, "Decision reason", 1000);
  const result = await db.rpc("decide_creator_approval_request", {
    p_request_id: requestId,
    p_action: action,
    p_actor_id: actor,
    p_reason: reason,
    p_counter_content_amount: contentAmount,
    p_counter_ad_rights_amount: rightsAmount
  });
  if (result.error?.code === "P0002") throw new CreatorError(result.error.message || "Approval request not found", 404);
  if (result.error?.code === "42501") throw new CreatorError(result.error.message || "Admin access required", 403);
  if (["23514", "22023", "40001"].includes(result.error?.code)) throw new CreatorError(result.error.message || "Approval request changed; reload the queue", 409);
  return checkDb(result, "decideCreatorApprovalRequest").data;
}

async function submitCreatorOffer(db, workId, value, actorId) {
  creatorId(workId);
  const input = objectInput(value, "Creator offer");
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Recorder identity is required", 403);
  const party = text(input.offer_party, "Offer party", 20, true)?.toUpperCase();
  if (!["CREATOR", "TEAM"].includes(party)) throw new CreatorError("Offer party must be CREATOR or TEAM");
  const approach = checkDb(await db.from("creator_work_approaches")
    .select("status, creator_quote_content_amount, creator_quote_ad_rights_amount")
    .eq("creator_work_id", workId).maybeSingle(), "creatorApproach").data;
  if (approach?.status !== "submitted") {
    throw new CreatorError("Submit Approach with the Creator Total first. It becomes the Creator's opening amount in Negotiation.", 409);
  }
  const openingOffer = checkDb(await db.from("creator_offers").select("id")
    .eq("creator_work_id", workId).eq("offer_party", "CREATOR")
    .order("round_number", { ascending: true }).limit(1).maybeSingle(), "creatorOffers").data;
  if (!openingOffer) {
    throw new CreatorError("The Creator opening amount from Approach is missing. Reload this work before continuing Negotiation.", 409);
  }
  const contentAmount = quoteMoney(input.content_amount, "Content amount");
  if (contentAmount === null) throw new CreatorError("Enter a content amount");
  const rightsAmount = input.ad_rights_amount == null || input.ad_rights_amount === ""
    ? null : quoteMoney(input.ad_rights_amount, "AD Rights amount");
  const pricingMode = text(input.pricing_mode || "PACKAGE", "Pricing mode", 20, true)?.toUpperCase();
  if (!["ITEMIZED", "PACKAGE"].includes(pricingMode)) throw new CreatorError("Pricing mode must be ITEMIZED or PACKAGE");
  const terms = input.terms_snapshot == null ? {} : objectInput(input.terms_snapshot, "Offer terms");
  const note = text(input.note, "Offer note", 1000);
  const result = await db.rpc("submit_creator_offer", {
    p_creator_work_id: workId,
    p_offer_party: party,
    p_content_amount: contentAmount,
    p_ad_rights_amount: rightsAmount,
    p_pricing_mode: pricingMode,
    p_terms_snapshot: terms,
    p_note: note,
    p_actor_id: actor
  });
  if (result.error?.code === "P0002") throw new CreatorError(result.error.message || "Creator work not found", 404);
  if (result.error?.code === "42501") throw new CreatorError(result.error.message || "Active employee required", 403);
  if (["23514", "22023", "40001"].includes(result.error?.code)) throw new CreatorError(result.error.message || "Offer could not be saved", 409);
  return checkDb(result, "submitCreatorOffer").data;
}

async function listCreatorOffers(db, workId) {
  creatorId(workId);
  const [workResult, acceptedDealResult, offersResult] = await Promise.all([
    db.from("creator_works").select("id, accepted_offer_id, accepted_deal_id").eq("id", workId).maybeSingle(),
    db.from("creator_accepted_deals").select("accepted_offer_id, accepted_total").eq("creator_work_id", workId).eq("is_current", true).maybeSingle(),
    db.from("creator_offers")
      .select("id, creator_work_id, round_number, offer_party, created_by, content_amount, ad_rights_amount, total_amount, legacy_reported_total, pricing_mode, terms_snapshot, note, supersedes_offer_id, source_kind, created_at")
      .eq("creator_work_id", workId).order("round_number", { ascending: true }).order("created_at", { ascending: true })
  ]);
  const work = checkDb(workResult, "listCreatorOffers").data;
  if (!work) throw new CreatorError("Creator work not found", 404);
  const acceptedDeal = checkDb(acceptedDealResult, "acceptedDeal").data || null;
  const acceptedOfferId = acceptedDeal?.accepted_offer_id || work.accepted_offer_id || null;
  const offers = checkDb(offersResult, "listCreatorOffers").data || [];
  const actorIds = [...new Set(offers.map(offer => offer.created_by).filter(Boolean))];
  const ids = offers.map(offer => offer.id);
  const [actorsResult, requestsResult] = await Promise.all([
    actorIds.length ? db.from("employee_users").select("id, employee_name").in("id", actorIds) : Promise.resolve({ data: [], error: null }),
    ids.length ? db.from("creator_approval_requests")
      .select("id, target_id, status, requested_by, requested_at, decided_by, decided_at, decision_reason")
      .eq("target_kind", "OFFER").in("target_id", ids).order("requested_at", { ascending: true })
      : Promise.resolve({ data: [], error: null })
  ]);
  const actors = checkDb(actorsResult, "listCreatorOffers").data || [];
  const actorNames = new Map(actors.map(actor => [actor.id, actor.employee_name]));
  const requests = checkDb(requestsResult, "listCreatorOffers").data || [];
  const requestsByOffer = new Map();
  for (const request of requests) {
    if (!requestsByOffer.has(request.target_id)) requestsByOffer.set(request.target_id, []);
    requestsByOffer.get(request.target_id).push(request);
  }
  return offers.map(offer => ({
    ...offer,
    is_accepted: Boolean(acceptedOfferId && offer.id === acceptedOfferId),
    accepted_total: offer.id === acceptedOfferId ? acceptedDeal?.accepted_total ?? offer.total_amount : null,
    created_by_name: actorNames.get(offer.created_by) || (offer.created_by ? "Former team member" : "Name not recorded"),
    approval_requests: requestsByOffer.get(offer.id) || []
  }));
}

async function getCreatorWorkPendingPriceApproval(db, workId) {
  creatorId(workId);
  const result = checkDb(await db.from("creator_approval_requests")
    .select("id, target_kind, target_id, source_kind, requested_at")
    .eq("creator_work_id", workId).eq("request_kind", "PRICE").eq("status", "pending")
    .order("requested_at", { ascending: false }).limit(1).maybeSingle(), "listCreatorOffers");
  return result.data || null;
}

async function listCreatorPayables(db, workId, { includeRightsPurchases = false } = {}) {
  creatorId(workId);
  const work = checkDb(await db.from("creator_works").select("id, accepted_offer_id, accepted_deal_id, creator_settlement_status, legacy_influencer_id, assigned_team_member_id, founder_decision, team_response_status, archived_at")
    .eq("id", workId).maybeSingle(), "creatorPayable").data;
  if (!work) throw new CreatorError("Creator work not found", 404);
  const [legacyResult, acceptedDealResult, payableResult, balanceResult, reconciliationResult, allRightsPurchasesResult] = await Promise.all([
    work.legacy_influencer_id
      ? db.from("creator_legacy_payment_history").select("source_event, payment_done_at")
        .eq("source_influencer_id", work.legacy_influencer_id).order("source_version", { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    db.from("creator_accepted_deals")
      .select("id, accepted_offer_id, accepted_total, creator_amount, ad_rights_amount, amount_status, allocation_status, transfer_reconciliation_status, source_kind, historical_only, source_snapshot")
      .eq("creator_work_id", workId).eq("is_current", true).maybeSingle(),
    db.from("creator_payables").select("id, creator_work_id, accepted_deal_id, accepted_offer_id, rights_purchase_id, amount, creator_amount, ad_rights_amount, handler_date, status, created_by, created_at, submitted_at, approved_by, approved_at, rejected_by, rejected_at, invalidated_by, invalidated_at, revision")
      .eq("creator_work_id", workId).order("created_at", { ascending: true }),
    db.from("creator_payable_balances").select("accepted_total, accepted_creator_total, accepted_ad_rights_total, paid_total, paid_creator_amount, paid_ad_rights_amount, reserved_total, outstanding_balance, outstanding_creator_amount, outstanding_ad_rights_amount, settlement_status, accepted_deal_id, amount_available, reconciliation_status")
      .eq("creator_work_id", workId).maybeSingle(),
    db.from("creator_accepted_deal_reconciliations")
      .select("id, original_accepted_deal_id, replacement_accepted_deal_id, reconciled_by, reconciled_at, accepted_total, creator_amount, ad_rights_amount, note, evidence_file_name, evidence_content_type, evidence_size_bytes, settlement_ready, settlement_hold_reason")
      .eq("creator_work_id", workId).order("reconciled_at", { ascending: false }),
    includeRightsPurchases
      ? db.from("creator_rights_purchases")
        .select("id, creator_work_id, purchase_kind, source_kind, monthly_rate, whole_months, total_amount, execution_link, status, created_by, created_at")
        .eq("creator_work_id", workId).order("created_at", { ascending: true })
      : Promise.resolve({ data: [], error: null })
  ]);
  const legacy = checkDb(legacyResult, "creatorPayable").data;
  work.legacy_payment_done_at = legacy?.source_event === "deleted" ? null : legacy?.payment_done_at || null;
  work.legacy_payment_history_present = Boolean(legacy && legacy.source_event !== "deleted");
  const acceptedDeal = checkDb(acceptedDealResult, "creatorPayable").data || null;
  work.accepted_deal = acceptedDeal;
  const payables = checkDb(payableResult, "creatorPayable").data || [];
  const rightsPurchaseRows = checkDb(allRightsPurchasesResult, "creatorRightsPurchase").data || [];
  const rightsPurchaseIds = [...new Set([
    ...payables.map(payable => payable.rights_purchase_id),
    ...rightsPurchaseRows.map(purchase => purchase.id)
  ].filter(Boolean))];
  let rightsPurchaseLookupRows = rightsPurchaseRows;
  if (!includeRightsPurchases && rightsPurchaseIds.length) {
    const rightsPurchaseResult = await db.from("creator_rights_purchases")
      .select("id, monthly_rate, whole_months, total_amount, status").in("id", rightsPurchaseIds);
    rightsPurchaseLookupRows = checkDb(rightsPurchaseResult, "creatorPayable").data || [];
  }
  const rightsPurchasesById = new Map(rightsPurchaseLookupRows.map(row => [row.id, row]));
  const ledgerBalance = checkDb(balanceResult, "creatorPayable").data || null;
  const acceptedDealBalanceIsReconciled = Boolean(acceptedDeal && work.accepted_deal_id === acceptedDeal.id && (
    acceptedDeal.historical_only !== true
    && acceptedDeal.source_kind !== "handler_reconciliation"
    &&
    acceptedDeal.amount_status === "known"
    && acceptedDeal.allocation_status === "itemized"
    && ((acceptedDeal.source_kind === "native"
      && acceptedDeal.transfer_reconciliation_status === "native_accepted"
      && acceptedDeal.accepted_offer_id === work.accepted_offer_id)
      || (acceptedDeal.transfer_reconciliation_status === "linked"
        && acceptedDeal.accepted_offer_id === work.accepted_offer_id))
  ));
  const balance = acceptedDealBalanceIsReconciled
    ? { ...(ledgerBalance || {}), balance_available: true }
    : {
      ...(ledgerBalance || {}),
      accepted_total: acceptedDeal?.accepted_total ?? null,
      accepted_creator_total: acceptedDeal?.creator_amount ?? null,
      accepted_ad_rights_total: acceptedDeal?.ad_rights_amount ?? null,
      outstanding_balance: null,
      outstanding_creator_amount: null,
      outstanding_ad_rights_amount: null,
      settlement_status: acceptedDeal?.historical_only ? "historical_only" : "needs_reconciliation",
      balance_available: false
    };
  const ids = payables.map(payable => payable.id);
  const purchaseIds = rightsPurchaseRows.map(purchase => purchase.id);
  const [fileResult, paymentResult, requestResult, rightsFileResult, rightsRequestResult] = await Promise.all([
    ids.length ? db.from("creator_payable_invoice_files").select("id, payable_id, file_name, content_type, file_size_bytes, uploaded_by, uploaded_at, deleted_by, deleted_at, delete_reason")
      .in("payable_id", ids).order("uploaded_at", { ascending: true }) : Promise.resolve({ data: [], error: null }),
    ids.length ? db.from("creator_payments").select("id, payable_id, amount, marked_paid_by, marked_paid_at, note").in("payable_id", ids)
      : Promise.resolve({ data: [], error: null }),
    ids.length ? db.from("creator_approval_requests").select("id, target_id, status, requested_by, requested_at, decided_by, decided_at, decision_reason")
      .eq("request_kind", "PAYMENT").in("target_id", ids) : Promise.resolve({ data: [], error: null }),
    includeRightsPurchases && purchaseIds.length ? db.from("creator_rights_purchase_invoice_files")
      .select("id, rights_purchase_id, file_name, content_type, file_size_bytes, uploaded_by, uploaded_at, deleted_by, deleted_at, delete_reason")
      .in("rights_purchase_id", purchaseIds).order("uploaded_at", { ascending: true }) : Promise.resolve({ data: [], error: null }),
    includeRightsPurchases && purchaseIds.length ? db.from("creator_approval_requests")
      .select("id, target_id, status, requested_by, requested_at, decided_by, decided_at, decision_reason")
      .eq("request_kind", "AD_RIGHTS").eq("target_kind", "RIGHTS_PURCHASE").in("target_id", purchaseIds)
      : Promise.resolve({ data: [], error: null })
  ]);
  const files = checkDb(fileResult, "creatorPayable").data || [];
  const payments = checkDb(paymentResult, "creatorPayable").data || [];
  const requests = checkDb(requestResult, "creatorPayable").data || [];
  const rightsFiles = checkDb(rightsFileResult, "creatorRightsPurchase").data || [];
  const rightsRequests = checkDb(rightsRequestResult, "creatorRightsPurchase").data || [];
  const reconciliations = checkDb(reconciliationResult, "acceptedDealReconciliation").data || [];
  const employeeIds = [...new Set([
    work.assigned_team_member_id,
    ...payments.map(payment => payment.marked_paid_by),
    ...reconciliations.map(row => row.reconciled_by)
  ].filter(Boolean))];
  const employeeRows = employeeIds.length
    ? checkDb(await db.from("employee_users").select("id, employee_name").in("id", employeeIds), "creatorPayable").data || []
    : [];
  const employeeNames = new Map(employeeRows.map(row => [row.id, row.employee_name]));
  work.assigned_team_member_name = work.assigned_team_member_id
    ? employeeNames.get(work.assigned_team_member_id) || "Former team member" : null;
  const paymentActorNames = employeeNames;
  const reconcilerNames = employeeNames;
  const reconciliationHistory = reconciliations.map(row => ({
    ...row,
    reconciled_by_name: row.reconciled_by ? reconcilerNames.get(row.reconciled_by) || "Former team member" : null
  }));
  const reconciliation = reconciliationHistory[0] || null;
  const filesByPayable = new Map();
  for (const file of files) {
    if (!filesByPayable.has(file.payable_id)) filesByPayable.set(file.payable_id, []);
    filesByPayable.get(file.payable_id).push(file);
  }
  const paymentsByPayable = new Map(payments.map(payment => [payment.payable_id, {
    ...payment,
    marked_paid_by_name: payment.marked_paid_by ? paymentActorNames.get(payment.marked_paid_by) || "Former team member" : "Name not recorded"
  }]));
  const requestsByPayable = new Map(requests.map(request => [request.target_id, request]));
  const payableRows = payables.map(payable => ({ ...payable,
    rights_purchase: payable.rights_purchase_id ? rightsPurchasesById.get(payable.rights_purchase_id) || null : null,
    invoice_files: filesByPayable.get(payable.id) || [],
    payment: paymentsByPayable.get(payable.id) || null,
    approval_request: requestsByPayable.get(payable.id) || null
  }));
  const rightsFilesByPurchase = new Map();
  for (const file of rightsFiles) {
    if (!rightsFilesByPurchase.has(file.rights_purchase_id)) rightsFilesByPurchase.set(file.rights_purchase_id, []);
    rightsFilesByPurchase.get(file.rights_purchase_id).push(file);
  }
  const rightsRequestsByPurchase = new Map(rightsRequests.map(request => [request.target_id, request]));
  const rightsPurchaseSummaries = includeRightsPurchases ? rightsPurchaseRows.map(purchase => {
    const installments = payableRows.filter(payable => payable.rights_purchase_id === purchase.id);
    const paidAmount = installments.reduce((sum, payable) => sum + (payable.payment ? Number(payable.payment.amount) || 0 : 0), 0);
    const reservedAmount = installments.reduce((sum, payable) => sum + (["draft", "pending", "approved", "paid"].includes(payable.status) ? Number(payable.amount) || 0 : 0), 0);
    return {
      ...purchase, report_included: false, installments,
      paid_amount: paidAmount,
      outstanding_balance: Math.max(0, Number(purchase.total_amount || 0) - paidAmount),
      reserved_amount: reservedAmount,
      available_balance: Math.max(0, Number(purchase.total_amount || 0) - reservedAmount),
      invoice_files: rightsFilesByPurchase.get(purchase.id) || [],
      approval_request: rightsRequestsByPurchase.get(purchase.id) || null
    };
  }) : undefined;
  return {
    work,
    balance,
    reconciliation,
    reconciliations: reconciliationHistory,
    data: payableRows,
    ...(includeRightsPurchases ? { rights_purchases: rightsPurchaseSummaries } : {})
  };
}

async function reconcileCreatorAcceptedDeal(db, workId, value, actorId) {
  void db; void workId; void value; void actorId;
  throw new CreatorError("Incomplete legacy accepted-deal records are historical only and cannot be reconciled or made payable.", 409);
}

async function getCreatorAcceptedDealReconciliationFilePath(db, workId, reconciliationId) {
  creatorId(workId); creatorId(reconciliationId);
  const result = checkDb(await db.from("creator_accepted_deal_reconciliations")
    .select("id, creator_work_id, evidence_storage_bucket, evidence_storage_path, evidence_file_name")
    .eq("id", reconciliationId).eq("creator_work_id", workId).maybeSingle(), "acceptedDealReconciliationFile");
  if (!result.data?.evidence_storage_path) throw new CreatorError("Reconciliation evidence file not found", 404);
  return result.data;
}

async function createCreatorPayable(db, workId, value, actorId) {
  creatorId(workId);
  const input = objectInput(value, "Creator payable");
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Recorder identity is required", 403);
  const amount = quoteMoney(input.amount, "Installment amount");
  if (amount === null || Number(amount) <= 0) throw new CreatorError("Enter a positive installment amount");
  const handlerDate = dateOnly(currentIstDateOnly(), "Installment creation date", true);
  const rightsPurchaseId = input.rights_purchase_id == null || input.rights_purchase_id === ""
    ? null : creatorId(input.rights_purchase_id);
  const result = rightsPurchaseId
    ? await db.rpc("create_creator_rights_payable", {
      p_creator_work_id: workId, p_rights_purchase_id: rightsPurchaseId,
      p_amount: amount, p_handler_date: handlerDate, p_actor_id: actor
    })
    : await db.rpc("create_creator_payable_total", {
      p_creator_work_id: workId, p_amount: amount,
      p_handler_date: handlerDate, p_actor_id: actor
    });
  if (result.error?.code === "P0002") throw new CreatorError(result.error.message || "Creator work not found", 404);
  if (result.error?.code === "42501") throw new CreatorError(result.error.message || "Active employee required", 403);
  if (["23514", "22023", "40001"].includes(result.error?.code)) throw new CreatorError(result.error.message || "Payable could not be created", 409);
  return checkDb(result, "createCreatorPayable").data;
}

async function listCreatorRightsPurchases(db, workId, preloadedPayables = null) {
  creatorId(workId);
  const work = preloadedPayables?.work || checkDb(await db.from("creator_works").select("id, accepted_offer_id")
    .eq("id", workId).maybeSingle(), "creatorRightsPurchase").data;
  if (!work) throw new CreatorError("Creator work not found", 404);
  const purchaseRows = checkDb(await db.from("creator_rights_purchases")
    .select("id, creator_work_id, purchase_kind, source_kind, monthly_rate, whole_months, total_amount, execution_link, status, created_by, created_at")
    .eq("creator_work_id", workId).order("created_at", { ascending: true }), "creatorRightsPurchase").data || [];
  const purchaseIds = purchaseRows.map(purchase => purchase.id);
  if (!purchaseIds.length) return { work, data: [] };
  const [fileResult, requestResult] = await Promise.all([
    db.from("creator_rights_purchase_invoice_files")
      .select("id, rights_purchase_id, file_name, content_type, file_size_bytes, uploaded_by, uploaded_at, deleted_by, deleted_at, delete_reason")
      .in("rights_purchase_id", purchaseIds).order("uploaded_at", { ascending: true }),
    db.from("creator_approval_requests")
      .select("id, target_id, status, requested_by, requested_at, decided_by, decided_at, decision_reason")
      .eq("request_kind", "AD_RIGHTS").eq("target_kind", "RIGHTS_PURCHASE").in("target_id", purchaseIds)
  ]);
  const files = checkDb(fileResult, "creatorRightsPurchase").data || [];
  const requests = checkDb(requestResult, "creatorRightsPurchase").data || [];
  const filesByPurchase = new Map();
  for (const file of files) {
    if (!filesByPurchase.has(file.rights_purchase_id)) filesByPurchase.set(file.rights_purchase_id, []);
    filesByPurchase.get(file.rights_purchase_id).push(file);
  }
  const requestsByPurchase = new Map(requests.map(request => [request.target_id, request]));
  const payableHistoryResult = preloadedPayables || await listCreatorPayables(db, workId);
  work.assigned_team_member_name = payableHistoryResult.work.assigned_team_member_name || null;
  const payableHistory = payableHistoryResult.data;
  return { work, data: purchaseRows.map(purchase => {
    const installments = payableHistory.filter(payable => payable.rights_purchase_id === purchase.id);
    const paidAmount = installments.reduce((sum, payable) => sum + (payable.payment ? Number(payable.payment.amount) || 0 : 0), 0);
    const reservedAmount = installments.reduce((sum, payable) => sum + (["draft", "pending", "approved", "paid"].includes(payable.status) ? Number(payable.amount) || 0 : 0), 0);
    return {
      ...purchase, report_included: false, installments,
      paid_amount: paidAmount,
      outstanding_balance: Math.max(0, Number(purchase.total_amount || 0) - paidAmount),
      reserved_amount: reservedAmount,
      available_balance: Math.max(0, Number(purchase.total_amount || 0) - reservedAmount),
      invoice_files: filesByPurchase.get(purchase.id) || [],
      approval_request: requestsByPurchase.get(purchase.id) || null
    };
  }) };
}

async function getCreatorWorkPaymentSummary(db, workId) {
  const payables = await listCreatorPayables(db, workId, { includeRightsPurchases: true });
  // Payable rows already carry payment, invoice and approval details. The Work Details
  // rights panel only needs purchase terms and balance values; omit the same installments
  // nested a second time to keep this combined response smaller.
  const rightsPurchaseSummaries = (payables.rights_purchases || []).map(({ installments, ...purchase }) => purchase);
  return { work: payables.work, balance: payables.balance, reconciliation: payables.reconciliation,
    reconciliations: payables.reconciliations, data: payables.data, rights_purchases: rightsPurchaseSummaries };
}

async function createCreatorRightsPurchase(db, workId, value, actorId) {
  creatorId(workId);
  const input = objectInput(value, "AD Rights purchase");
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Recorder identity is required", 403);
  const rate = quoteMoney(input.monthly_rate, "AD Rights monthly rate");
  if (rate === null || Number(rate) <= 0) throw new CreatorError("Enter a positive monthly AD Rights rate");
  const months = exactInteger(input.whole_months, "AD Rights duration");
  if (months === null || BigInt(months) < 1n || BigInt(months) > 1200n) throw new CreatorError("AD Rights duration must be between 1 and 1,200 whole months");
  const executionLink = httpUrl(input.execution_link, "Execution link", true);
  const result = await db.rpc("create_creator_rights_purchase", {
    p_creator_work_id: workId, p_monthly_rate: rate, p_whole_months: Number(months),
    p_execution_link: executionLink, p_actor_id: actor
  });
  if (result.error?.code === "P0002") throw new CreatorError(result.error.message || "Creator work not found", 404);
  if (result.error?.code === "42501") throw new CreatorError(result.error.message || "Active employee required", 403);
  if (["23514", "22023", "40001"].includes(result.error?.code)) throw new CreatorError(result.error.message || "AD Rights purchase could not be created", 409);
  return checkDb(result, "creatorRightsPurchase").data;
}

async function insertUniqueCreatorInvoiceAssociations(db, { table, ownerField, ownerId, rows, context, isRightsPurchase = false }) {
  const requested = new Map();
  for (const row of rows) {
    const key = `${row.storage_bucket}\0${row.storage_path}`;
    if (!requested.has(key)) requested.set(key, row); // Keep the first filename for identical bytes in one owner set.
  }
  if (isRightsPurchase) {
    const purchase = checkDb(await db.from("creator_rights_purchases").select("id,status")
      .eq("id", ownerId).maybeSingle(), context).data;
    if (!purchase) throw new CreatorError("AD Rights purchase not found", 404);
    if (!["draft", "pending"].includes(purchase.status)) throw new CreatorError("This AD Rights invoice set is closed to changes", 409);
  }
  const loadExisting = async () => {
    const result = checkDb(await db.from(table)
      .select(`id, ${ownerField}, storage_bucket, storage_path, file_name, content_type, file_size_bytes, uploaded_by, uploaded_at`)
      .eq(ownerField, ownerId).is("deleted_at", null), context);
    return new Map((result.data || []).map(row => [`${row.storage_bucket}\0${row.storage_path}`, row]));
  };
  let existing = await loadExisting();
  const inserted = new Map();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const missing = [...requested.entries()].filter(([key]) => !existing.has(key) && !inserted.has(key)).map(([, row]) => row);
    if (!missing.length) break;
    const result = await db.from(table).insert(missing)
      .select(`id, ${ownerField}, storage_bucket, storage_path, file_name, content_type, file_size_bytes, uploaded_by, uploaded_at`);
    if (!result.error) {
      for (const row of result.data || []) inserted.set(`${row.storage_bucket}\0${row.storage_path}`, row);
      continue;
    }
    const isUniqueRace = result.error.code === "23505";
    const mayBeRightsSetRace = isRightsPurchase && result.error.code === "23514";
    if (!isUniqueRace && !mayBeRightsSetRace) checkDb(result, context);
    // A concurrent request may win the owner/path index (23505) or lock the
    // AD Rights invoice set after inserting these same paths (23514). Treat
    // either as idempotent only if a fresh pre-approval read finds every path.
    if (mayBeRightsSetRace) {
      const freshPurchase = checkDb(await db.from("creator_rights_purchases").select("id,status")
        .eq("id", ownerId).maybeSingle(), context).data;
      if (!freshPurchase || !["draft", "pending"].includes(freshPurchase.status)) checkDb(result, context);
    }
    existing = await loadExisting();
    if (mayBeRightsSetRace && [...requested.keys()].every(key => existing.has(key))) break;
    if (mayBeRightsSetRace) checkDb(result, context);
    if (attempt === 2 && [...requested.keys()].some(key => !existing.has(key) && !inserted.has(key))) {
      throw new CreatorError("Invoice attachments changed concurrently. Reload and retry.", 409);
    }
  }
  const unresolved = [...requested.keys()].filter(key => !existing.has(key) && !inserted.has(key));
  if (unresolved.length) throw new CreatorError("Invoice attachment could not be saved. Reload and retry.", 409);
  return [...requested.keys()].map(key => inserted.get(key) || existing.get(key));
}

async function addCreatorRightsPurchaseInvoiceFiles(db, purchaseId, files, actorId) {
  creatorId(purchaseId);
  if (!Array.isArray(files) || files.length < 1 || files.length > 50) throw new CreatorError("Upload between 1 and 50 AD Rights invoice files");
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Uploader identity is required", 403);
  const rows = files.map(file => ({
    rights_purchase_id: purchaseId, storage_bucket: file.storage_bucket, storage_path: file.storage_path,
    file_name: text(file.file_name, "Invoice file name", 255, true),
    content_type: text(file.content_type, "Invoice content type", 120, true),
    file_size_bytes: Number(file.file_size_bytes), uploaded_by: actor
  }));
  for (const row of rows) {
    if (!row.storage_bucket || !row.storage_path || !Number.isInteger(row.file_size_bytes) || row.file_size_bytes < 1 || row.file_size_bytes > 20 * 1024 * 1024) {
      throw new CreatorError("Each AD Rights invoice must be 20 MB or smaller");
    }
  }
  return insertUniqueCreatorInvoiceAssociations(db, { table: "creator_rights_purchase_invoice_files", ownerField: "rights_purchase_id",
    ownerId: purchaseId, rows, context: "creatorRightsInvoice", isRightsPurchase: true });
}

async function submitCreatorRightsPurchase(db, purchaseId, actorId) {
  creatorId(purchaseId);
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Recorder identity is required", 403);
  const result = await db.rpc("submit_creator_rights_purchase", { p_rights_purchase_id: purchaseId, p_actor_id: actor });
  if (result.error?.code === "P0002") throw new CreatorError(result.error.message || "AD Rights purchase not found", 404);
  if (result.error?.code === "42501") throw new CreatorError(result.error.message || "Only the purchase handler may submit it", 403);
  if (["23514", "22023", "40001"].includes(result.error?.code)) throw new CreatorError(result.error.message || "AD Rights purchase could not be submitted", 409);
  return checkDb(result, "creatorRightsPurchase").data;
}

async function getCreatorRightsPurchaseInvoicePath(db, purchaseId, fileId) {
  creatorId(purchaseId); creatorId(fileId);
  const result = checkDb(await db.from("creator_rights_purchase_invoice_files")
    .select("id, rights_purchase_id, storage_bucket, storage_path, file_name, content_type")
    .eq("id", fileId).eq("rights_purchase_id", purchaseId).is("deleted_at", null).maybeSingle(), "creatorRightsInvoice");
  if (!result.data) throw new CreatorError("AD Rights invoice file not found", 404);
  return { ...result.data, ...await resolveCreatorDocumentStorage(db, result.data.storage_bucket, result.data.storage_path, "creatorRightsInvoice") };
}

async function deleteCreatorRightsPurchaseInvoice(db, purchaseId, fileId, actorId, reason) {
  creatorId(purchaseId); creatorId(fileId);
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Founder identity is required", 403);
  const result = checkDb(await db.from("creator_rights_purchase_invoice_files").update({
    deleted_by: actor, deleted_at: new Date().toISOString(), delete_reason: text(reason, "Deletion note", 1000)
  }).eq("id", fileId).eq("rights_purchase_id", purchaseId).is("deleted_at", null)
    .select("id, storage_bucket, storage_path, file_name, deleted_at").maybeSingle(), "creatorRightsInvoice");
  if (!result.data) throw new CreatorError("AD Rights invoice is already deleted or unavailable", 409);
  return result.data;
}

async function submitCreatorPayable(db, payableId, actorId) {
  creatorId(payableId);
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Recorder identity is required", 403);
  const result = await db.rpc("submit_creator_payable", { p_payable_id: payableId, p_actor_id: actor });
  if (result.error?.code === "P0002") throw new CreatorError(result.error.message || "Payable not found", 404);
  if (result.error?.code === "42501") throw new CreatorError(result.error.message || "Only the payable handler may submit it", 403);
  if (["23514", "22023", "40001"].includes(result.error?.code)) throw new CreatorError(result.error.message || "Payable could not be submitted", 409);
  return checkDb(result, "submitCreatorPayable").data;
}

async function discardCreatorPayable(db, payableId, actorId) {
  creatorId(payableId);
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Recorder identity is required", 403);
  const result = await db.rpc("discard_creator_payable", { p_payable_id: payableId, p_actor_id: actor });
  if (result.error?.code === "P0002") throw new CreatorError(result.error.message || "Payable not found", 404);
  if (result.error?.code === "42501") throw new CreatorError(result.error.message || "Only the handler may discard it", 403);
  if (["23514", "22023", "40001"].includes(result.error?.code)) throw new CreatorError(result.error.message || "Payable could not be discarded", 409);
  return checkDb(result, "discardCreatorPayable").data;
}

async function assertCreatorPayableInvoiceDraft(db, payableId) {
  creatorId(payableId);
  const payable = checkDb(await db.from("creator_payables").select("id, status")
    .eq("id", payableId).maybeSingle(), "creatorPayableInvoice").data;
  if (!payable) throw new CreatorError("Payable not found", 404);
  if (payable.status !== "draft") throw new CreatorError("Invoice set is frozen once the payment request is submitted", 409);
  return payable;
}

async function addCreatorPayableInvoiceFiles(db, payableId, files, actorId) {
  await assertCreatorPayableInvoiceDraft(db, payableId);
  if (!Array.isArray(files) || files.length < 1 || files.length > 50) throw new CreatorError("Upload between 1 and 50 invoice files");
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Uploader identity is required", 403);
  const rows = files.map(file => ({
    payable_id: payableId, storage_bucket: file.storage_bucket, storage_path: file.storage_path,
    file_name: text(file.file_name, "Invoice file name", 255, true),
    content_type: text(file.content_type, "Invoice content type", 120, true),
    file_size_bytes: Number(file.file_size_bytes), uploaded_by: actor
  }));
  for (const row of rows) {
    if (!row.storage_bucket || !row.storage_path || !Number.isInteger(row.file_size_bytes) || row.file_size_bytes < 1 || row.file_size_bytes > 20 * 1024 * 1024) {
      throw new CreatorError("Each invoice file must be 20 MB or smaller");
    }
  }
  return insertUniqueCreatorInvoiceAssociations(db, { table: "creator_payable_invoice_files", ownerField: "payable_id",
    ownerId: payableId, rows, context: "creatorPayableInvoice" });
}

async function getCreatorPayableInvoicePath(db, payableId, fileId) {
  creatorId(payableId); creatorId(fileId);
  const result = checkDb(await db.from("creator_payable_invoice_files")
    .select("id, payable_id, storage_bucket, storage_path, file_name, content_type")
    .eq("id", fileId).eq("payable_id", payableId).is("deleted_at", null).maybeSingle(), "creatorPayableInvoice");
  if (!result.data) throw new CreatorError("Invoice file not found", 404);
  return { ...result.data, ...await resolveCreatorDocumentStorage(db, result.data.storage_bucket, result.data.storage_path, "creatorPayableInvoice") };
}

async function deleteCreatorPayableInvoice(db, payableId, fileId, actorId, reason) {
  creatorId(payableId); creatorId(fileId);
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Founder identity is required", 403);
  await assertCreatorPayableInvoiceDraft(db, payableId);
  const normalizedReason = text(reason, "Deletion note", 1000);
  const result = checkDb(await db.from("creator_payable_invoice_files").update({
    deleted_by: actor, deleted_at: new Date().toISOString(), delete_reason: normalizedReason
  }).eq("id", fileId).eq("payable_id", payableId).is("deleted_at", null)
    .select("id, storage_bucket, storage_path, file_name, deleted_at").maybeSingle(), "creatorPayableInvoice");
  if (!result.data) throw new CreatorError("Invoice file is already deleted or unavailable", 409);
  return result.data;
}

async function decideCreatorPayable(db, requestId, value, actorId) {
  creatorId(requestId);
  const input = objectInput(value, "Payment approval decision");
  const action = text(input.action, "Payment approval action", 20, true)?.toLowerCase();
  if (!["approved", "rejected"].includes(action)) throw new CreatorError("Choose approve or reject");
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Founder identity is required", 403);
  const result = await db.rpc("decide_creator_payable", {
    p_request_id: requestId, p_action: action, p_actor_id: actor,
    p_reason: text(input.reason, "Decision reason", 1000)
  });
  if (result.error?.code === "P0002") throw new CreatorError(result.error.message || "Payment request not found", 404);
  if (result.error?.code === "42501") throw new CreatorError(result.error.message || "Admin access required", 403);
  if (["23514", "22023", "40001"].includes(result.error?.code)) throw new CreatorError(result.error.message || "Payment request changed; reload the queue", 409);
  return checkDb(result, "decideCreatorPayable").data;
}

async function markCreatorPayablePaid(db, payableId, value, actorId) {
  creatorId(payableId);
  const input = objectInput(value || {}, "Payment settlement");
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Founder identity is required", 403);
  const result = await db.rpc("mark_creator_payable_paid", {
    p_payable_id: payableId, p_actor_id: actor,
    p_note: text(input.note, "Payment note", 1000)
  });
  if (result.error?.code === "P0002") throw new CreatorError(result.error.message || "Payable not found", 404);
  if (result.error?.code === "42501") throw new CreatorError(result.error.message || "Admin access required", 403);
  if (["23514", "22023", "40001"].includes(result.error?.code)) throw new CreatorError(result.error.message || "Payment could not be marked paid", 409);
  return checkDb(result, "markCreatorPayablePaid").data;
}

async function decideCreatorWork(db, id, value, actorId) {
  creatorId(id);
  const input = objectInput(value, "Founder decision");
  const action = text(input.action, "Founder action", 20, true)?.toLowerCase();
  if (!["accept", "renegotiate", "reject"].includes(action)) throw new CreatorError("Choose accept, renegotiate, or reject");
  const actor = actorId ? creatorId(actorId) : null;
  const pendingRequest = checkDb(await db.from("creator_approval_requests").select("id")
    .eq("creator_work_id", id).eq("request_kind", "PRICE").eq("status", "pending")
    .order("requested_at", { ascending: false }).limit(1).maybeSingle(), "listCreatorApprovalRequests").data;
  if (!pendingRequest) throw new CreatorError("No pending normalized Founder approval exists for this work", 409);
  const requestAction = action === "accept" ? "approved" : action === "renegotiate" ? "countered" : "rejected";
  const decision = await decideCreatorApprovalRequest(db, pendingRequest.id, {
    action: requestAction,
    reason: input.reason,
    content_amount: input.price,
    ad_rights_amount: input.ad_rights_amount
  }, actor);
  if (action === "reject") return { id, action, founder_decision: "rejected", approval_request: decision };
  if (action === "renegotiate") return { id, action, founder_decision: "approved", founder_offer_price: input.price, team_response_status: "pending", approval_request: decision };
  return { id, action, founder_decision: "approved", team_response_status: "accepted", approval_request: decision };
}

async function respondToCreatorWorkOffer(db, id, value, actorId) {
  creatorId(id);
  const input = objectInput(value, "Team response");
  const action = text(input.action, "Team response", 20, true)?.toLowerCase();
  if (!["accept", "renegotiate"].includes(action)) throw new CreatorError("Choose accept or renegotiate");
  const actor = actorId ? creatorId(actorId) : null;
  const workResult = checkDb(await db.from("creator_works").select("id, founder_decision, founder_offer_price, founder_decision_type, team_response_status, negotiation_started").eq("id", id).maybeSingle(), "listWorks");
  const work = workResult.data;
  if (!work) throw new CreatorError("Creator work not found", 404);
  if (work.founder_decision !== "approved") throw new CreatorError("This work is not awaiting a team response", 409);
  const note = text(input.note, "Response note", 1000);
  const now = new Date().toISOString();
  if (action === "renegotiate") {
    const price = quoteMoney(input.price, "Creator counter-price");
    if (price === null) throw new CreatorError("Enter the creator's counter-price");
    const rightsAmount = input.ad_rights_amount == null || input.ad_rights_amount === ""
      ? null : quoteMoney(input.ad_rights_amount, "Creator counter AD Rights amount");
    const modernOffers = checkDb(await db.from("creator_offers").select("id")
      .eq("creator_work_id", id).in("offer_party", ["TEAM", "FOUNDER"]).limit(1), "creatorOffers");
    if (!modernOffers.data?.length) throw new CreatorError("The approved offer is missing from this work's normalized offer history", 409);
    const response = await db.rpc("respond_to_creator_offer", {
      p_creator_work_id: id, p_action: action, p_content_amount: price,
      p_ad_rights_amount: rightsAmount, p_note: note, p_actor_id: actor
    });
    if (["23514", "22023", "40001"].includes(response.error?.code)) throw new CreatorError(response.error.message || "Creator response could not be saved", 409);
    return checkDb(response, "respondToCreatorOffer").data;
  }
  const offers = checkDb(await db.from("creator_offers").select("id, offer_party, total_amount, round_number")
    .eq("creator_work_id", id).in("offer_party", ["TEAM", "FOUNDER"])
    .order("round_number", { ascending: false }).limit(1), "creatorOffers").data || [];
  const currentOffer = offers[0];
  const founderCounterMatches = currentOffer?.offer_party === "FOUNDER"
    && Number(currentOffer.total_amount) === Number(work.founder_offer_price);
  if (work.team_response_status === "pending" || founderCounterMatches) {
    const response = await db.rpc("respond_to_creator_offer", {
      p_creator_work_id: id, p_action: action, p_content_amount: null,
      p_ad_rights_amount: null, p_note: note, p_actor_id: actor
    });
    if (["23514", "22023", "40001"].includes(response.error?.code)) throw new CreatorError(response.error.message || "Creator response could not be saved", 409);
    const result = checkDb(response, "respondToCreatorOffer").data || {};
    if (action === "accept") return {
      ...result, id, founder_decision: "approved", team_response_status: "accepted",
      work_status: "negotiation_complete", accepted_offer_id: result.accepted_offer_id || currentOffer?.id || null
    };
    return result;
  }
  throw new CreatorError("The approved offer is missing from this work's offer history", 409);
}

async function getCreatorWork(db, id) {
  creatorId(id);
  const result = checkDb(await db.from("creator_works").select("*").eq("id", id).maybeSingle(), "listWorks");
  if (!result.data) throw new CreatorError("Creator work not found", 404);
  const work = result.data;
  const [assignedWork] = await addCreatorAssigneeNames(db, [work]);
  const assignmentResult = checkDb(await db.from("creator_work_assignment_history")
    .select("id, assigned_team_member_id, assigned_by, assigned_at, ended_at")
    .eq("creator_work_id", id).order("assigned_at", { ascending: true }), "workAssignment");
  const assignmentRows = assignmentResult.data || [];
  const historyEmployeeIds = [...new Set(assignmentRows.flatMap(row => [row.assigned_team_member_id, row.assigned_by]).filter(Boolean))];
  const historyEmployees = historyEmployeeIds.length
    ? checkDb(await db.from("employee_users").select("id, employee_name").in("id", historyEmployeeIds), "assignee")
    : { data: [] };
  const historyNames = new Map((historyEmployees.data || []).map(row => [row.id, row.employee_name]));
  const assignmentHistory = assignmentRows.map(row => ({
    ...row,
    assigned_team_member_name: row.assigned_team_member_id ? historyNames.get(row.assigned_team_member_id) || "Former team member" : null,
    assigned_by_name: row.assigned_by ? historyNames.get(row.assigned_by) || "Former team member" : null
  }));
  const workEventsResult = checkDb(await db.from("creator_work_events")
    .select("id, event_kind, changed_by, actor_attribution, occurred_at, before_snapshot, after_snapshot, reason")
    .eq("creator_work_id", id).order("occurred_at", { ascending: true }).order("id", { ascending: true }), "workHistory");
  const workEvents = workEventsResult.data || [];
  const eventActorIds = [...new Set(workEvents.map(event => event.changed_by).filter(Boolean))];
  const eventActors = eventActorIds.length
    ? checkDb(await db.from("employee_users").select("id, employee_name").in("id", eventActorIds), "workHistory").data || []
    : [];
  const eventActorNames = new Map(eventActors.map(actor => [actor.id, actor.employee_name]));
  const eventHistory = workEvents.map(event => ({ ...event, changed_by_name: event.changed_by ? eventActorNames.get(event.changed_by) || "Former team member" : null }));
  const creator = work.creator_profile_id ? await getCreatorProfile(db, work.creator_profile_id) : null;
  const creatorAccount = work.creator_account_id
    ? checkDb(await db.from("creator_accounts").select("id, creator_profile_id, instagram_username, instagram_profile_url, is_primary")
      .eq("id", work.creator_account_id).maybeSingle(), "creatorAccounts").data
    : null;
  const legacySnapshots = await listLatestCreatorLegacySnapshots(db, [work.legacy_influencer_id], "listWorks");
  const sourceSnapshot = legacySnapshots.get(work.legacy_influencer_id)
    || (work.work_data && typeof work.work_data === "object" ? work.work_data : {});
  const acceptedDealResult = checkDb(await db.from("creator_accepted_deals")
    .select("id, accepted_offer_id, accepted_total, creator_amount, ad_rights_amount, amount_status, allocation_status, transfer_reconciliation_status, source_kind, accepted_at, accepted_by, source_snapshot")
    .eq("creator_work_id", id).eq("is_current", true).maybeSingle(), "acceptedDeal");
  const acceptedDeal = acceptedDealResult.data || null;
  const offers = await listCreatorOffers(db, id);
  const acceptedOfferId = acceptedDeal?.accepted_offer_id || null;
  const acceptedOffer = offers.find(offer => offer.id === acceptedOfferId) || null;
  const quotationRounds = offers.map(offer => {
    const latestRequest = [...(offer.approval_requests || [])]
      .sort((left, right) => String(right.requested_at || "").localeCompare(String(left.requested_at || "")))[0] || null;
    return {
      quotation_number: offer.round_number,
      price: offer.total_amount === null ? (offer.legacy_reported_total === null ? null : String(offer.legacy_reported_total)) : String(offer.total_amount),
      status: latestRequest?.status || (offer.id === acceptedOfferId ? "accepted" : "recorded"),
      at: offer.created_at,
      actor_id: offer.created_by,
      event_type: offer.source_kind === "legacy_import" ? "legacy_offer" : "offer",
      actor_name: offer.created_by_name,
      offer_by: offer.offer_party,
      decision: latestRequest?.status || null,
      decision_note: latestRequest?.decision_reason || offer.note || null
    };
  });
  const acceptedRoundSource = acceptedDeal?.source_snapshot?.accepted_quotation_number
    ?? sourceSnapshot.accepted_quotation_number;
  const acceptedQuotationNumber = acceptedRoundSource == null || acceptedRoundSource === ""
    ? acceptedOffer?.round_number ?? null
    : Number.isInteger(Number(acceptedRoundSource)) ? Number(acceptedRoundSource) : null;
  const acceptedQuotationPrice = acceptedDeal?.accepted_total ?? null;
  return {
    ...assignedWork,
    creator,
    creator_account: creatorAccount,
    assignment_history: assignmentHistory,
    work_events: eventHistory,
    work_data: sourceSnapshot,
    accepted_deal: acceptedDeal,
    work_status: creatorWorkStatus(assignedWork, sourceSnapshot),
    negotiation_details: {
      quotation_rounds: quotationRounds,
      accepted_quotation_number: acceptedQuotationNumber,
      accepted_quotation_price: acceptedQuotationPrice
    }
  };
}

async function getCreatorWorkAudit(db, id) {
  creatorId(id);
  const [workResult, eventsResult] = await Promise.all([
    db.from("creator_works").select("id, title, assigned_team_member_id, is_on_hold, hold_set_at, hold_set_by, archived_at, archive_reason")
      .eq("id", id).maybeSingle(),
    db.from("creator_work_events").select("id, event_kind, changed_by, actor_attribution, occurred_at, reason")
      .eq("creator_work_id", id).order("occurred_at", { ascending: true }).order("id", { ascending: true })
  ]);
  const work = checkDb(workResult, "workHistory").data;
  if (!work) throw new CreatorError("Creator work not found", 404);
  const events = checkDb(eventsResult, "workHistory").data || [];
  const employeeIds = [...new Set([
    work.assigned_team_member_id, work.hold_set_by,
    ...events.map(event => event.changed_by)
  ].filter(Boolean))];
  const employeeRows = employeeIds.length
    ? checkDb(await db.from("employee_users").select("id, employee_name").in("id", employeeIds), "workHistory").data || []
    : [];
  const employeeNames = new Map(employeeRows.map(employee => [employee.id, employee.employee_name]));
  return {
    ...work,
    assigned_team_member_name: work.assigned_team_member_id ? employeeNames.get(work.assigned_team_member_id) || "Former team member" : null,
    hold_set_by_name: work.hold_set_by ? employeeNames.get(work.hold_set_by) || "Former team member" : null,
    work_events: events.map(event => ({
      ...event,
      changed_by_name: event.changed_by ? employeeNames.get(event.changed_by) || "Former team member" : null
    }))
  };
}

async function getCreatorWorkHistory(db, id) {
  creatorId(id);
  const selectedResult = checkDb(await db.from("creator_works").select("*").eq("id", id).maybeSingle(), "listWorks");
  if (!selectedResult.data) throw new CreatorError("Creator work not found", 404);
  const selected = selectedResult.data;
  const profileId = selected.creator_profile_id;
  if (!profileId) return { creator: null, works: [selected], selected_work_id: selected.id };
  const identityIds = await getCreatorIdentityProfileIds(db, profileId);

  const canonicalProfileId = identityIds[0];
  const [worksResult, profileResult, accountsResult] = await Promise.all([
    db.from("creator_works").select("*").in("creator_profile_id", identityIds).order("created_at", { ascending: false }),
    db.from("creator_profiles").select(CREATOR_PROFILE_COLUMNS).eq("id", canonicalProfileId).maybeSingle(),
    listCreatorAccountsForProfiles(db, identityIds)
  ]);
  const works = checkDb(worksResult, "listWorks").data || [];
  const profileRow = checkDb(profileResult, "listProfiles").data;
  if (!profileRow) throw new CreatorError("Creator not found", 404);
  const accounts = accountsResult.length ? accountsResult : [{
    id: null, creator_profile_id: canonicalProfileId, instagram_username: profileRow.instagram_username,
    instagram_profile_url: profileRow.instagram_profile_url, followers_count: profileRow.followers_count,
    is_primary: true, legacy_projection: true
  }];
  const profile = { ...profileRow, instagram_accounts: accounts.map(account => account.creator_profile_id === canonicalProfileId
    ? account : { ...account, is_primary: false, primary_for_merged_profile: account.is_primary }) };
  const archiveEvents = profileRow.archived_at
    ? checkDb(await db.from("creator_profile_events").select("id, event_kind, changed_by, occurred_at, snapshot, reason")
      .eq("creator_profile_id", canonicalProfileId).order("occurred_at", { ascending: true }), "creatorProfileHistory").data || []
    : [];

  const workIds = works.map(work => work.id);
  const [legacySnapshots, assignmentResult, approachResult, roundHistoryResult, offerHistoryResult, acceptedDealsResult] = workIds.length
    ? await Promise.all([
      listLatestCreatorLegacySnapshots(db, works.map(work => work.legacy_influencer_id), "listWorks"),
      db.from("creator_work_assignment_history")
        .select("id, creator_work_id, assigned_team_member_id, assigned_by, assigned_at, ended_at")
        .in("creator_work_id", workIds).order("assigned_at", { ascending: true }),
      db.from("creator_work_approaches")
        .select("creator_work_id, status, creator_quote_content_amount, creator_quote_ad_rights_amount")
        .in("creator_work_id", workIds),
      db.from("creator_negotiation_round_history")
        .select("id, creator_work_id, quotation_number, price, status, recorded_at, actor_id, event_type, decision, decision_note, offer_by")
        .in("creator_work_id", workIds).order("recorded_at", { ascending: true }).order("id", { ascending: true }),
      db.from("creator_offers")
        .select("id, creator_work_id, round_number, offer_party, content_amount, ad_rights_amount, total_amount")
        .in("creator_work_id", workIds).order("round_number", { ascending: true }),
      db.from("creator_accepted_deals")
        .select("id, creator_work_id, accepted_offer_id, accepted_total")
        .in("creator_work_id", workIds).eq("is_current", true)
    ])
    : [new Map(), { data: [] }, { data: [] }, { data: [] }, { data: [] }, { data: [] }];
  checkDb(assignmentResult, "workAssignment");
  checkDb(approachResult, "creatorApproach");
  checkDb(roundHistoryResult, "workflowNegotiation");
  checkDb(offerHistoryResult, "workflowNegotiation");
  checkDb(acceptedDealsResult, "creatorAcceptedDeal");
  const approachesByWork = new Map((approachResult.data || []).map(row => [row.creator_work_id, row]));
  const offersByWork = new Map();
  const offersById = new Map();
  const acceptedDealsByWork = new Map((acceptedDealsResult.data || []).map(deal => [deal.creator_work_id, deal]));
  for (const offer of offerHistoryResult.data || []) {
    offersById.set(offer.id, offer);
    if (!offersByWork.has(offer.creator_work_id)) offersByWork.set(offer.creator_work_id, []);
    offersByWork.get(offer.creator_work_id).push(offer);
  }
  const roundHistoryByWork = new Map();
  for (const row of roundHistoryResult.data || []) {
    if (!roundHistoryByWork.has(row.creator_work_id)) roundHistoryByWork.set(row.creator_work_id, []);
    roundHistoryByWork.get(row.creator_work_id).push(row);
  }
  const actorIds = [...new Set((roundHistoryResult.data || []).map(row => row.actor_id).filter(Boolean))];
  const assignmentRows = assignmentResult.data || [];
  const assignmentsByWork = new Map();
  for (const row of assignmentRows) {
    if (!assignmentsByWork.has(row.creator_work_id)) assignmentsByWork.set(row.creator_work_id, []);
    assignmentsByWork.get(row.creator_work_id).push(row);
  }

  const employeeIds = [...new Set([
    profile.assigned_team_member_id,
    ...works.map(work => work.assigned_team_member_id),
    ...assignmentRows.flatMap(row => [row.assigned_team_member_id, row.assigned_by]),
    ...actorIds,
    ...archiveEvents.map(row => row.changed_by)
  ].filter(Boolean))];
  const employeesResult = employeeIds.length
    ? checkDb(await db.from("employee_users").select("id, employee_name").in("id", employeeIds), "assignee")
    : { data: [] };
  const employeeNames = new Map((employeesResult.data || []).map(employee => [employee.id, employee.employee_name]));
  const actorNames = employeeNames;
  profile.archive_history = archiveEvents.map(event => ({
    ...event,
    changed_by_name: event.changed_by ? employeeNames.get(event.changed_by) || "Former team member" : "Former team member"
  }));
  const assignmentHistory = rows => rows.map(row => ({
    ...row,
    assigned_team_member_name: row.assigned_team_member_id ? employeeNames.get(row.assigned_team_member_id) || "Former team member" : null,
    assigned_by_name: row.assigned_by ? employeeNames.get(row.assigned_by) || "Former team member" : null
  }));
  const creator = {
    ...profile,
    assigned_team_member_name: profile.assigned_team_member_id
      ? employeeNames.get(profile.assigned_team_member_id) || null
      : null
  };
  const history = works.map(work => {
    const legacy = legacySnapshots.get(work.legacy_influencer_id)
      || (work.work_data && typeof work.work_data === "object" ? work.work_data : {});
    const status = creatorWorkStatus(work, legacy);
    const roundRows = roundHistoryByWork.get(work.id) || [];
    const approach = approachesByWork.get(work.id) || null;
    const workOffers = offersByWork.get(work.id) || [];
    const openingCreatorOffer = workOffers.find(offer => offer.round_number === 1 && offer.offer_party === "CREATOR")
      || workOffers.find(offer => offer.offer_party === "CREATOR") || null;
    const acceptedDeal = acceptedDealsByWork.get(work.id) || null;
    const acceptedOffer = offersById.get(work.accepted_offer_id || acceptedDeal?.accepted_offer_id) || null;
    const approachQuoteRecorded = approach && (approach.creator_quote_content_amount != null || approach.creator_quote_ad_rights_amount != null);
    const approachQuoteTotal = approachQuoteRecorded
      ? formatMoneyString(
        (moneyCents(String(approach.creator_quote_content_amount ?? "0"), "Approach content quote") || 0n)
        + (moneyCents(String(approach.creator_quote_ad_rights_amount ?? "0"), "Approach AD Rights quote") || 0n)
      )
      : null;
    const namedOffers = new Set(roundRows.filter(row => row.event_type === "saved" && row.offer_by)
      .map(row => `${row.quotation_number}:${row.price}`));
    return {
      ...work,
      work_status: status,
      approach_status: approach?.status || null,
      approach_creator_quote_total: approachQuoteTotal,
      opening_creator_quote_total: approachQuoteTotal ?? openingCreatorOffer?.total_amount ?? null,
      accepted_offer_total: acceptedOffer?.total_amount ?? acceptedDeal?.accepted_total ?? null,
      assigned_team_member_name: work.assigned_team_member_id
        ? employeeNames.get(work.assigned_team_member_id) || null
        : null,
      negotiation_decision: legacy?.negotiation_decision || null,
      rejection_reason: legacy?.rejection_reason || work.rejection_reason || null,
      rejected_at: legacy?.rejected_at || work.rejected_at || null,
      rejection_source: legacy?.rejection_source || work.rejection_source || null,
      assignment_history: assignmentHistory(assignmentsByWork.get(work.id) || []),
      negotiation_details: {
        quotation_rounds: roundRows.filter(row => !(row.event_type === "saved" && Number(row.quotation_number) !== 1 && !row.offer_by && !row.actor_id
          && namedOffers.has(`${row.quotation_number}:${row.price}`))).map(row => ({
          quotation_number: row.quotation_number,
          price: row.price === null ? null : String(row.price),
          status: row.status,
          at: row.recorded_at,
          actor_id: row.actor_id,
          actor_name: row.offer_by || (row.actor_id ? actorNames.get(row.actor_id) || "Former team member" : null),
          event_type: row.event_type,
          decision: row.decision,
          decision_note: row.decision_note
        })),
        accepted_quotation_number: legacy?.accepted_quotation_number ?? null,
        accepted_quotation_price: legacy?.accepted_quotation_price ?? null
      },
      work_data: legacy || work.work_data || {}
    };
  });
  return { selected_work_id: id, creator, works: history };
}

async function listCreatorProfileFollowups(db, profileId, query = {}) {
  creatorId(profileId);
  const { offset, limit } = pageOptions(query);
  const historyResult = checkDb(await db.from("creator_legacy_followup_history")
    .select("source_followup_id, source_version, source_event, creator_profile_id, creator_work_id, source_influencer_id, topic_discussed, quoted_price, discussion_notes, contacted_at, next_followup_at, legacy_status, founder_price, price_history, final_price, finalized_at, source_created_at, source_snapshot")
    .eq("creator_profile_id", profileId)
    .order("source_version", { ascending: false }), "listWorks");
  const byId = new Map();
  for (const history of historyResult.data || []) {
    if (!history?.source_followup_id || history.source_event === "deleted" || byId.has(history.source_followup_id)) continue;
    const row = {
      ...(history.source_snapshot && typeof history.source_snapshot === "object" ? history.source_snapshot : {}),
      id: history.source_followup_id,
      creator_profile_id: profileId,
      creator_work_id: history.creator_work_id,
      influencer_id: history.source_influencer_id,
      topic_discussed: history.topic_discussed,
      quoted_price: history.quoted_price,
      discussion_notes: history.discussion_notes,
      contacted_at: history.contacted_at,
      next_followup_at: history.next_followup_at,
      status: history.legacy_status,
      founder_price: history.founder_price,
      price_history: history.price_history,
      final_price: history.final_price,
      finalized_at: history.finalized_at,
      created_at: history.source_created_at
    };
    byId.set(row.id, row);
  }
  const all = [...byId.values()].sort((left, right) => {
    const created = String(right.created_at || "").localeCompare(String(left.created_at || ""));
    return created || String(right.id || "").localeCompare(String(left.id || ""));
  });
  const page = all.slice(offset, offset + limit).map(row => ({
    ...row,
    quoted_price: row.quoted_price == null ? null : String(row.quoted_price),
    founder_price: row.founder_price == null ? null : String(row.founder_price),
    final_price: row.final_price == null ? null : String(row.final_price)
  }));
  return { data: page, total: all.length, hasMore: offset + page.length < all.length };
}

async function listCreators(db, query = {}) {
  const { offset, limit } = pageOptions(query);
  const team = query.team === undefined || query.team === "" || query.team === "all"
    ? "all"
    : creatorTeam(query.team, true);
  let profileIds = null;
  if (team !== "all") {
    const workTeam = team === "MARKETING" ? "PERFORMANCE" : team;
    const [workProfilesResult, directProfilesResult] = await Promise.all([
      db.from("creator_works").select("creator_profile_id").eq("creator_team", workTeam),
      db.from("creator_profiles").select("id").eq("creator_team", team)
    ]);
    const workProfiles = checkDb(workProfilesResult, "list").data || [];
    const directProfiles = checkDb(directProfilesResult, "list").data || [];
    profileIds = [...new Set([...workProfiles.map(row => row.creator_profile_id), ...directProfiles.map(row => row.id)].filter(Boolean))];
    if (!profileIds.length) return { data: [], total: 0, hasMore: false };
  }

  const page = await listCreatorProfiles(db, {
    ...query,
    summary: "1",
    _creatorProfileIds: profileIds
  });
  const profiles = page.data || [];
  const workSummaries = profiles.flatMap(profile => profile.works || []);
  const snapshotMap = await listLatestCreatorLegacySnapshots(
    db, workSummaries.map(work => work.legacy_influencer_id), "list"
  );
  const projected = profiles.map(profile => {
    const works = profile.works || [];
    const selectedWork = works.find(work => work.id === profile.latest_active_work?.id)
      || profile.latest_work || works[0] || null;
    const legacy = selectedWork?.legacy_influencer_id
      ? snapshotMap.get(selectedWork.legacy_influencer_id) || {}
      : {};
    const status = selectedWork?.work_status || "not_started";
    const normalizedQuotationStatus = status === "rejected" ? "declined"
      : selectedWork?.accepted_offer_id ? "accepted"
        : selectedWork?.founder_decision === "approved" || selectedWork?.negotiation_started ? "negotiating"
          : legacy.quotation_status || null;
    return {
      ...legacy,
      ...profile,
      id: selectedWork?.legacy_influencer_id || profile.id,
      creator_profile_id: profile.id,
      creator_work_id: selectedWork?.id || null,
      approach_creator_work_id: selectedWork?.id || null,
      creator_team: selectedWork?.creator_team || profile.creator_team,
      assigned_team_member_id: selectedWork?.assigned_team_member_id || profile.assigned_team_member_id,
      work_status: status,
      quotation_status: normalizedQuotationStatus,
      negotiation_completed: Boolean(selectedWork?.accepted_offer_id),
      payment_complete: selectedWork?.creator_settlement_status === "fully_paid",
      payment_history_complete: works.some(work => work.creator_settlement_status === "fully_paid"),
      works,
      work_count: profile.work_count || works.length,
      creator_teams: profile.creator_teams || [],
      latest_work: profile.latest_work || null,
      latest_active_work: profile.latest_active_work || null
    };
  });
  const named = await addCreatorAssigneeNames(db, projected);
  return {
    ...page,
    data: await addCreatorApproachWorkIds(db, named)
  };
}

async function addCreatorApproachWorkIds(db, creators) {
  const legacyIds = [...new Set(creators.map(creator => creator.id).filter(Boolean))];
  if (!legacyIds.length) return creators;
  const worksResult = checkDb(await db.from("creator_works").select("id, creator_profile_id, legacy_influencer_id")
    .in("legacy_influencer_id", legacyIds), "list");
  const workIdByLegacyId = new Map((worksResult.data || [])
    .filter(work => work.id && work.legacy_influencer_id)
    .map(work => [work.legacy_influencer_id, work.id]));
  const profileIdByLegacyId = new Map((worksResult.data || [])
    .filter(work => work.creator_profile_id && work.legacy_influencer_id)
    .map(work => [work.legacy_influencer_id, work.creator_profile_id]));
  const profileIds = [...new Set(profileIdByLegacyId.values())];
  const profilesResult = profileIds.length
    ? checkDb(await db.from("creator_profiles").select("id, relationship_status").in("id", profileIds), "list")
    : { data: [] };
  const relationshipStatusByProfileId = new Map((profilesResult.data || []).map(profile => [profile.id, profile.relationship_status]));
  const workIds = [...new Set([...workIdByLegacyId.values()])];
  const approachesResult = workIds.length
    ? checkDb(await db.from("creator_work_approaches").select("creator_work_id, status, saved_at, submitted_at")
      .in("creator_work_id", workIds), "list")
    : { data: [] };
  const approachesByWorkId = new Map((approachesResult.data || []).map(approach => [approach.creator_work_id, approach]));
  return creators.map(creator => {
    const approachWorkId = workIdByLegacyId.get(creator.id) || null;
    const approach = approachWorkId ? approachesByWorkId.get(approachWorkId) : null;
    return {
      ...creator,
      creator_profile_id: profileIdByLegacyId.get(creator.id) || null,
      ...(relationshipStatusByProfileId.has(profileIdByLegacyId.get(creator.id))
        ? { relationship_status: relationshipStatusByProfileId.get(profileIdByLegacyId.get(creator.id)) }
        : {}),
      approach_creator_work_id: approachWorkId,
      ...(approach ? {
        approach_completed: approach.status === "submitted",
        approach_saved_at: approach.submitted_at || approach.saved_at || null
      } : {})
    };
  });
}

async function listDispatchProducts(db) {
  const result = checkDb(await db.from("product_map_items").select("component_name, db_price"), "list");
  const namesByKey = new Map();
  for (const row of result.data || []) {
    const name = typeof row?.component_name === "string" ? row.component_name.trim() : "";
    const price = Number(row?.db_price);
    if (name && Number.isFinite(price) && price >= 0 && !namesByKey.has(name.toLocaleLowerCase())) {
      namesByKey.set(name.toLocaleLowerCase(), { component_name: name, db_price: price.toFixed(2) });
    }
  }
  const products = [...namesByKey.values()];
  products.sort((left, right) => left.component_name.localeCompare(right.component_name, undefined, { sensitivity: "base" }));
  return products;
}

async function addCreatorAssigneeNames(db, creators) {
  const employeeIds = [...new Set(creators.flatMap(creator => [
    creator.assigned_team_member_id, creator.found_by_employee_id, creator.recorded_by_employee_id
  ]).filter(Boolean))];
  if (!employeeIds.length) return creators;
  const result = checkDb(await db.from("employee_users")
    .select("id, employee_name")
    .in("id", employeeIds), "list");
  const names = new Map((result.data || []).map(employee => [employee.id, employee.employee_name]));
  return creators.map(creator => ({
    ...creator,
    assigned_team_member_name: creator.assigned_team_member_id
      ? names.get(creator.assigned_team_member_id) || null
      : null,
    found_by_employee_name: creator.found_by_employee_id ? names.get(creator.found_by_employee_id) || "Former team member" : null,
    recorded_by_employee_name: creator.recorded_by_employee_id ? names.get(creator.recorded_by_employee_id) || "Former team member" : null
  }));
}

async function addCreatorPaymentHistory(db, creators) {
  const usernames = [...new Set(creators
    .map(creator => String(creator.instagram_username || "").trim().replace(/^@/, "").toLowerCase())
    .filter(Boolean))];
  if (!usernames.length) return creators;
  const result = checkDb(await db.from("creator_legacy_latest_source_snapshot")
    .select("source_id, event_kind, source_row")
    .eq("source_table", "influencers")
    .in("source_row->>instagram_username", usernames), "list");
  const records = (result.data || [])
    .filter(snapshot => snapshot?.event_kind !== "deleted" && snapshot?.source_row)
    .map(snapshot => ({
      id: snapshot.source_id,
      instagram_username: snapshot.source_row.instagram_username,
      payment_done_at: snapshot.source_row.payment_done_at
    }));
  const paidUsernames = new Set(records
    .filter(record => record.payment_done_at)
    .map(record => String(record.instagram_username || "").trim().replace(/^@/, "").toLowerCase())
    .filter(Boolean));
  const paidIds = new Set(records
    .filter(record => record.id && record.payment_done_at)
    .map(record => String(record.id)));
  return creators.map(creator => ({
    ...creator,
    payment_history_complete: paidUsernames.has(String(creator.instagram_username || "").trim().replace(/^@/, "").toLowerCase()),
    payment_complete: paidIds.has(String(creator.id))
  }));
}

async function getCreator(db, id) {
  const creatorIdValue = creatorId(id);
  const result = checkDb(await db.from("creator_legacy_latest_source_snapshot")
    .select("source_id, event_kind, source_row")
    .eq("source_table", "influencers")
    .eq("source_id", creatorIdValue)
    .maybeSingle(), "list");
  if (!result.data || result.data.event_kind === "deleted" || !result.data.source_row) {
    throw new CreatorError("Creator not found", 404);
  }
  const creator = { ...result.data.source_row, id: result.data.source_id };
  return (await addCreatorAssigneeNames(db, [creator]))[0];
}

async function findCreatorByInstagramUsername(db, username) {
  const normalized = normalizeInstagramUsername(username);
  const result = checkDb(await db.from("creator_legacy_latest_source_snapshot")
    .select("source_id, event_kind, source_row")
    .eq("source_table", "influencers")
    .eq("source_row->>instagram_username", normalized), "lookup");
  let latest = null;
  let latestCreatedAt = null;
  for (const snapshot of result.data || []) {
    if (snapshot?.event_kind === "deleted" || !snapshot?.source_row || snapshot.source_row.instagram_username !== normalized) continue;
    const createdAt = timestampEpochMicros(snapshot.source_row.created_at);
    if (createdAt === null) throw new CreatorError("Creator snapshot has an invalid creation timestamp", 500);
    if (latestCreatedAt === null || createdAt > latestCreatedAt) {
      latest = { ...snapshot.source_row, id: snapshot.source_id };
      latestCreatedAt = createdAt;
    }
  }
  if (!latest) return null;
  return (await addCreatorAssigneeNames(db, [latest]))[0];
}

function creatorHistoryVideoCount(firstQuote) {
  return Array.isArray(firstQuote?.videos) ? firstQuote.videos.length : 0;
}

function creatorHistoryVideoAmount(firstQuote) {
  if (!Array.isArray(firstQuote?.videos) || !firstQuote.videos.length) return null;
  let hasAmount = false;
  const total = firstQuote.videos.reduce((sum, video) => {
    const amount = Number(video?.video_cost);
    if (!Number.isFinite(amount) || amount < 0) return sum;
    hasAmount = true;
    return sum + amount;
  }, 0);
  return hasAmount ? total : null;
}

function creatorHistoryCreatorAmount(record) {
  const itemizedVideoAmount = creatorHistoryVideoAmount(record.first_quote);
  if (itemizedVideoAmount !== null) return itemizedVideoAmount;
  // video_total is the legacy content allocation. Only fall back to quotation
  // fields when there is no separately recorded AD Rights amount.
  const videoTotal = Number(record.video_total);
  if (record.video_total !== null && record.video_total !== undefined && String(record.video_total).trim() !== "" && Number.isFinite(videoTotal) && videoTotal >= 0) return videoTotal;
  if (Number(record.ad_rights_total || 0) > 0) return 0;
  for (const value of [record.accepted_quotation_price, record.negotiated_rate, record.quotation]) {
    if (value === null || value === undefined || String(value).trim() === "") continue;
    const amount = Number(value);
    if (Number.isFinite(amount) && amount >= 0) return amount;
  }
  return 0;
}

function creatorHistoryExecutionProductCost(execution) {
  let totalCents = 0n;
  if (Array.isArray(execution?.products)) {
    for (const product of execution.products) {
      const quantity = Number(product?.quantity);
      if (!Number.isInteger(quantity) || quantity <= 0) continue;
      const unitPrice = moneyCents(String(product?.unit_price ?? ""), "Product unit price");
      if (unitPrice !== null) totalCents += unitPrice * BigInt(quantity);
    }
  }
  return fixedMoneyFromCents(totalCents);
}

function creatorHistoryPaidAdRightsAmount(record) {
  const raw = record.payment_ad_rights;
  if (raw == null || String(raw).trim() === "") return 0n;
  if (typeof raw !== "string") return null;
  const rows = raw.split(";");
  let total = 0n;
  for (const row of rows) {
    const match = row.trim().match(/^([0-9]+(?:\.[0-9]{1,2})?)\*([1-9][0-9]*)=([0-9]+(?:\.[0-9]{1,2})?)$/);
    if (!match) return null;
    const rate = moneyCents(match[1], "AD Rights rate");
    const months = BigInt(match[2]);
    const statedTotal = moneyCents(match[3], "AD Rights total");
    if (statedTotal !== rate * months) return null;
    total += statedTotal;
  }
  return total;
}

function creatorHistoryInvoicedAdRightsAmount(record) {
  if (!Array.isArray(record.payment_ad_rights_invoices)) return 0n;
  return record.payment_ad_rights_invoices.reduce((total, invoice) => {
    if (!invoice || typeof invoice !== "object" || !String(invoice.invoice_path || "").trim()) return total;
    const rateText = String(invoice.rate ?? "");
    const monthsText = String(invoice.months ?? "");
    if (!/^[0-9]+(?:\.[0-9]{1,2})?$/.test(rateText) || !/^[1-9][0-9]*$/.test(monthsText)) return total;
    const rate = moneyCents(rateText, "AD Rights rate");
    const months = BigInt(monthsText);
    return total + rate * months;
  }, 0n);
}

async function getCreatorHistory(db, username) {
  const normalized = typeof username === "string" ? username.trim().replace(/^@/, "").toLowerCase() : "";
  if (!/^[a-z0-9._]{1,30}$/.test(normalized)) throw new CreatorError("Invalid Instagram username");
  const legacyHistoryFields = [
    "name", "instagram_profile_url", "instagram_username", "previously_worked", "created_at",
    "quotation_status", "approach_completed", "negotiation_completed", "execution_saved_at",
    "payment_invoice_path", "payment_done_at", "payment_ad_rights", "payment_ad_rights_invoices", "first_quote", "video_total", "ad_rights_total",
    "quotation", "negotiated_rate", "accepted_quotation_price", "execution_date",
    "execution_product_cost", "execution_delivery_cost"
  ];
  const directSnapshots = checkDb(await db.from("creator_legacy_latest_source_snapshot")
    .select("source_id, event_kind, source_row")
    .eq("source_table", "influencers")
    .eq("source_row->>instagram_username", normalized), "history").data || [];
  const profileRows = checkDb(await db.from("creator_profiles")
    .select("id, name, instagram_username, relationship_status, merged_into_creator_profile_id")
    .eq("instagram_username", normalized), "history").data || [];
  const accountRows = checkDb(await db.from("creator_accounts")
    .select("id, creator_profile_id, instagram_username, instagram_profile_url").eq("instagram_username", normalized), "history").data || [];
  let profileIds = [...new Set([
    ...profileRows.map(row => row.id),
    ...accountRows.map(row => row.creator_profile_id)
  ].filter(Boolean))];
  if (profileIds.length) {
    const referencedProfiles = checkDb(await db.from("creator_profiles").select("id, merged_into_creator_profile_id")
      .in("id", profileIds), "history").data || [];
    profileIds = [...new Set([...profileIds, ...referencedProfiles.map(row => row.merged_into_creator_profile_id).filter(Boolean)])];
    const aliasRows = checkDb(await db.from("creator_profiles").select("id")
      .in("merged_into_creator_profile_id", profileIds), "history").data || [];
    profileIds = [...new Set([...profileIds, ...aliasRows.map(row => row.id)])];
  }
  const workRows = profileIds.length
    ? checkDb(await db.from("creator_works").select("id, creator_profile_id, creator_account_id, creator_team, work_number, title, work_status, creator_settlement_status, accepted_offer_id, accepted_deal_id, legacy_influencer_id, created_at, updated_at")
      .in("creator_profile_id", [...new Set(profileIds)]), "history").data || []
    : [];
  const legacyIds = [...new Set(workRows.map(work => work.legacy_influencer_id).filter(Boolean))];
  const linkedSnapshots = legacyIds.length
    ? checkDb(await db.from("creator_legacy_latest_source_snapshot")
      .select("source_id, event_kind, source_row")
      .eq("source_table", "influencers")
      .in("source_id", legacyIds), "history").data || []
    : [];
  const recordMap = new Map();
  for (const snapshot of [...directSnapshots, ...linkedSnapshots]) {
    if (!snapshot?.source_id || snapshot.event_kind === "deleted" || !snapshot.source_row) continue;
    const record = { id: snapshot.source_id };
    for (const field of legacyHistoryFields) record[field] = snapshot.source_row[field] ?? null;
    recordMap.set(String(record.id), record);
  }
  const worksByLegacyId = new Map(workRows.filter(work => work.legacy_influencer_id).map(work => [String(work.legacy_influencer_id), work]));
  const worksById = new Map(workRows.map(work => [String(work.id), work]));
  const workIds = [...new Set(workRows.map(work => work.id))];
  const nativeWorks = workRows.filter(work => !work.legacy_influencer_id);
  const nativeWorkIds = nativeWorks.map(work => work.id);
  const [nativeDealResult, executionResult, contentUnitResult, assignedAccountResult, profileDetailsResult] = await Promise.all([
    nativeWorkIds.length
      ? db.from("creator_accepted_deals").select("id, creator_work_id, accepted_total, creator_amount, ad_rights_amount, amount_status, allocation_status, historical_only, is_current")
        .in("creator_work_id", nativeWorkIds).eq("is_current", true)
      : Promise.resolve({ data: [] }),
    workIds.length
      ? db.from("creator_work_executions").select("creator_work_id, execution_date, products, no_product")
        .in("creator_work_id", workIds)
      : Promise.resolve({ data: [] }),
    nativeWorkIds.length
      ? db.from("creator_work_content_units").select("id, creator_work_id, ordinal")
        .in("creator_work_id", nativeWorkIds)
      : Promise.resolve({ data: [] }),
    nativeWorkIds.length
      ? db.from("creator_accounts").select("id, creator_profile_id, instagram_username, instagram_profile_url")
        .in("id", nativeWorks.map(work => work.creator_account_id).filter(Boolean))
      : Promise.resolve({ data: [] }),
    nativeWorkIds.length
      ? db.from("creator_profiles").select("id, name, instagram_username, relationship_status, merged_into_creator_profile_id")
        .in("id", [...new Set(nativeWorks.map(work => work.creator_profile_id))])
      : Promise.resolve({ data: [] })
  ]);
  const nativeDeals = new Map((checkDb(nativeDealResult, "history").data || []).map(deal => [String(deal.creator_work_id), deal]));
  const nativeExecutions = new Map((checkDb(executionResult, "history").data || []).map(row => [String(row.creator_work_id), row]));
  const nativeContentCounts = new Map();
  for (const unit of checkDb(contentUnitResult, "history").data || []) {
    const key = String(unit.creator_work_id);
    nativeContentCounts.set(key, (nativeContentCounts.get(key) || 0) + 1);
  }
  const nativeAccounts = new Map((checkDb(assignedAccountResult, "history").data || []).map(row => [String(row.id), row]));
  const nativeProfiles = new Map((checkDb(profileDetailsResult, "history").data || []).map(row => [String(row.id), row]));
  const payableRows = workIds.length
    ? checkDb(await db.from("creator_payables").select("id, creator_work_id, creator_amount, ad_rights_amount, status")
      .in("creator_work_id", workIds), "history").data || []
    : [];
  const payableIds = [...new Set(payableRows.map(payable => payable.id).filter(Boolean))];
  const activeInvoicePayables = payableIds.length
    ? checkDb(await db.from("creator_payable_invoice_files").select("payable_id")
      .in("payable_id", payableIds).is("deleted_at", null), "history").data || []
    : [];
  const hasActiveInvoice = new Set(activeInvoicePayables.map(file => String(file.payable_id)));
  const payablesByWork = new Map();
  for (const payable of payableRows) {
    if (!payablesByWork.has(String(payable.creator_work_id))) payablesByWork.set(String(payable.creator_work_id), []);
    payablesByWork.get(String(payable.creator_work_id)).push(payable);
  }
  const nativeRecords = nativeWorks.map(work => {
    const key = String(work.id);
    const profile = nativeProfiles.get(String(work.creator_profile_id)) || {};
    const account = nativeAccounts.get(String(work.creator_account_id)) || {};
    const deal = nativeDeals.get(key) || {};
    const execution = nativeExecutions.get(key) || {};
    const productCost = creatorHistoryExecutionProductCost(execution);
    const dealIsUsable = deal.amount_status === "known" && deal.historical_only !== true;
    const allocationIsUsable = dealIsUsable && deal.allocation_status === "itemized";
    const acceptedTotal = dealIsUsable ? deal.accepted_total : null;
    const creatorAmount = allocationIsUsable ? deal.creator_amount : null;
    const adRightsAmount = allocationIsUsable ? deal.ad_rights_amount : null;
    return {
      id: key,
      creator_work_id: work.id,
      source_kind: "normalized",
      name: profile.name || "Creator",
      instagram_username: account.instagram_username || profile.instagram_username || normalized,
      instagram_profile_url: account.instagram_profile_url || null,
      creator_team: work.creator_team || null,
      title: work.title || null,
      quotation_status: acceptedTotal == null ? "Not recorded" : "accepted",
      previously_worked: profile.relationship_status === "previously_worked",
      created_at: work.created_at || null,
      updated_at: work.updated_at || null,
      execution_date: execution.execution_date || null,
      first_quote: null,
      quotation: acceptedTotal,
      accepted_quotation_price: acceptedTotal,
      negotiated_rate: acceptedTotal,
      video_total: creatorAmount,
      ad_rights_total: adRightsAmount,
      execution_product_cost: productCost,
      // Normalized execution has no delivery-cost field; preserve unknown as null.
      execution_delivery_cost: null,
      _native_video_count: nativeContentCounts.get(key) || 0,
      _native_settlement_status: work.creator_settlement_status || null
    };
  });
  const recordsSource = [
    ...[...recordMap.values()].map(record => {
      const creatorWorkId = worksByLegacyId.get(String(record.id))?.id || null;
      const execution = creatorWorkId ? nativeExecutions.get(String(creatorWorkId)) : null;
      return {
        ...record,
        source_kind: "legacy_snapshot",
        creator_work_id: creatorWorkId,
        ...(execution ? {
          execution_product_cost: creatorHistoryExecutionProductCost(execution),
          execution_delivery_cost: null
        } : {})
      };
    }),
    ...nativeRecords
  ].sort((left, right) => {
    const leftCreatedAt = String(left.created_at || "");
    const rightCreatedAt = String(right.created_at || "");
    const leftTimestamp = Date.parse(leftCreatedAt);
    const rightTimestamp = Date.parse(rightCreatedAt);
    const leftHasTimestamp = Number.isFinite(leftTimestamp);
    const rightHasTimestamp = Number.isFinite(rightTimestamp);
    if (leftHasTimestamp && rightHasTimestamp && leftTimestamp !== rightTimestamp) return rightTimestamp - leftTimestamp;
    if (leftHasTimestamp !== rightHasTimestamp) return leftHasTimestamp ? -1 : 1;
    const byText = rightCreatedAt.localeCompare(leftCreatedAt);
    return byText || String(right.id || "").localeCompare(String(left.id || ""));
  });
  const records = recordsSource.map(record => {
    const work = record.source_kind === "normalized"
      ? worksById.get(String(record.creator_work_id))
      : worksByLegacyId.get(String(record.id));
    const workPayables = work ? payablesByWork.get(String(work.id)) || [] : [];
    const hasLedgerPayables = workPayables.length > 0;
    const invoicedCreatorAmount = hasLedgerPayables
      ? workPayables.filter(payable => ["pending", "approved", "paid"].includes(payable.status) && hasActiveInvoice.has(String(payable.id)))
        .reduce((sum, payable) => sum + (moneyCents(String(payable.creator_amount ?? "0"), "Creator amount") || 0n), 0n)
      : (record.payment_invoice_path ? (moneyCents(String(creatorHistoryCreatorAmount(record)), "Creator amount") || 0n) : 0n);
    const paid = hasLedgerPayables
      ? work.creator_settlement_status === "fully_paid"
      : Boolean(record.payment_done_at);
    const paidVideoCount = paid
      ? (record.source_kind === "normalized" ? record._native_video_count : creatorHistoryVideoCount(record.first_quote))
      : 0;
    const quotedVideoAmount = creatorHistoryVideoAmount(record.first_quote);
    const paidCreatorAmount = hasLedgerPayables
      ? workPayables.filter(payable => payable.status === "paid")
        .reduce((sum, payable) => sum + (moneyCents(String(payable.creator_amount ?? "0"), "Creator amount") || 0n), 0n)
      : (record.payment_done_at ? (moneyCents(String(creatorHistoryCreatorAmount(record)), "Creator amount") || 0n) : 0n);
    const paidVideoAmount = record.source_kind === "normalized"
      ? fixedMoneyFromCents(paidCreatorAmount)
      : (paid ? (quotedVideoAmount ?? (record.video_total == null ? 0 : Number(record.video_total))).toFixed(2) : "0.00");
    const invoicedAdRightsAmount = hasLedgerPayables
      ? workPayables.filter(payable => ["pending", "approved", "paid"].includes(payable.status) && hasActiveInvoice.has(String(payable.id)))
        .reduce((sum, payable) => sum + (moneyCents(String(payable.ad_rights_amount ?? "0"), "AD Rights amount") || 0n), 0n)
      : creatorHistoryInvoicedAdRightsAmount(record);
    const legacyPaidAdRights = record.payment_done_at ? creatorHistoryPaidAdRightsAmount(record) : 0n;
    const paidAdRightsAmount = hasLedgerPayables
      ? workPayables.filter(payable => payable.status === "paid")
        .reduce((sum, payable) => sum + (moneyCents(String(payable.ad_rights_amount ?? "0"), "AD Rights amount") || 0n), 0n)
      : (legacyPaidAdRights ?? 0n);
    const invoicedCreatorSpend = invoicedCreatorAmount + invoicedAdRightsAmount;
    const paidCreatorSpend = paidCreatorAmount + paidAdRightsAmount;
    return {
      ...record,
      paid,
      paid_video_count: paidVideoCount,
      paid_video_amount: paidVideoAmount,
      invoiced_creator_amount: fixedMoneyFromCents(invoicedCreatorAmount),
      paid_creator_amount: fixedMoneyFromCents(paidCreatorAmount),
      invoiced_ad_rights_amount: fixedMoneyFromCents(invoicedAdRightsAmount),
      paid_ad_rights_amount: fixedMoneyFromCents(paidAdRightsAmount),
      invoiced_creator_spend: fixedMoneyFromCents(invoicedCreatorSpend),
      paid_creator_spend: fixedMoneyFromCents(paidCreatorSpend),
      paid_total_amount: fixedMoneyFromCents(paidCreatorSpend)
    };
  });
  const paidRecords = records.filter(record => record.paid);
  const totalPaidVideoCount = paidRecords.reduce((total, record) => total + record.paid_video_count, 0);
  const totalPaidVideoAmount = records.reduce((total, record) => total + Number(record.paid_video_amount), 0);
  const totalInvoicedCreatorAmount = sumMoneyRows(records, "invoiced_creator_spend");
  const totalPaidCreatorAmount = sumMoneyRows(records, "paid_creator_spend");
  const totalInvoicedAdRightsAmount = sumMoneyRows(records, "invoiced_ad_rights_amount");
  const totalPaidAdRightsAmount = sumMoneyRows(records, "paid_ad_rights_amount");
  const totalProductCost = sumMoneyRows(records, "execution_product_cost");
  const totalDeliveryCost = sumMoneyRows(records, "execution_delivery_cost");
  const totalPaidAmount = sumMoneyRows(records, "paid_total_amount");
  return {
    instagram_username: normalized,
    total_records: records.length,
    paid_records: paidRecords.length,
    total_paid_video_count: totalPaidVideoCount,
    total_paid_video_amount: totalPaidVideoAmount.toFixed(2),
    total_invoiced_creator_amount: totalInvoicedCreatorAmount,
    total_paid_creator_amount: totalPaidCreatorAmount,
    total_invoiced_ad_rights_amount: totalInvoicedAdRightsAmount,
    total_paid_ad_rights_amount: totalPaidAdRightsAmount,
    total_product_cost: totalProductCost,
    total_delivery_cost: totalDeliveryCost,
    total_paid_amount: totalPaidAmount,
    records
  };
}

async function saveCreatorAttachmentRow(query, context, outcome) {
  // A lost response can follow a committed update. Only remove files on a definite rejection.
  outcome.cleanupSafe = false;
  const result = await query.maybeSingle();
  if (result.error && result.status >= 400 && result.status < 500 && result.status !== 408) {
    outcome.cleanupSafe = true;
  }
  checkDb(result, context);
  if (!result.data) {
    outcome.cleanupSafe = true;
    throw new CreatorError("Creator not found", 404);
  }
  return result.data;
}

function creatorApproachRpcError(error) {
  if (!error) return;
  if (error.code === "P0002") throw new CreatorError(error.message || "Creator work not found", 404);
  if (error.code === "42501") throw new CreatorError(error.message || "Approach access is required", 403);
  if (["23514", "22023", "40001"].includes(error.code)) throw new CreatorError(error.message || "Approach changed; reload this work", 409);
  checkDb({ error }, "creatorApproach");
}

function normalizeWorkApproach(value, allowIncomplete = false) {
  const approach = normalizeApproach(value, { allowIncomplete });
  const contentCents = moneyCents(approach.video_total, "Creator quote content total") || 0n;
  const rightsCents = moneyCents(approach.ad_rights_total, "Creator quote AD Rights total") || 0n;
  if (!allowIncomplete && contentCents + rightsCents <= 0n) throw new CreatorError("Creator quote must be greater than zero");
  return {
    approach_payload: {
      concept_idea: approach.approach_concept_idea,
      concept_link: approach.approach_concept_link,
      script_link: approach.approach_script_link,
      remarks: approach.approach_remarks,
      approach_date: approach.approach_date,
      approached_via: approach.approach_channels,
      quote: approach.first_quote
    },
    content_amount: formatMoneyString(contentCents),
    ad_rights_amount: formatMoneyString(rightsCents),
    quote: approach
  };
}

async function getCreatorWorkApproach(db, workId) {
  creatorId(workId);
  const result = checkDb(await db.from("creator_work_approaches").select("*")
    .eq("creator_work_id", workId).maybeSingle(), "creatorApproach");
  return result.data || {
    creator_work_id: workId, status: "empty", revision: 0,
    approach_payload: {}, communication_files: [],
    creator_quote_content_amount: "0.00", creator_quote_ad_rights_amount: "0.00"
  };
}

async function saveCreatorWorkApproach(db, workId, value, actorId, { submit = false } = {}, outcome = {}) {
  creatorId(workId);
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Recorder identity is required", 403);
  const normalized = normalizeWorkApproach(value, !submit);
  const uploadedFiles = normalizeApproachCommunicationFiles(value?.communication_files);
  const currentResult = checkDb(await db.from("creator_work_approaches")
    .select("status, revision, communication_files")
    .eq("creator_work_id", workId).maybeSingle(), "creatorApproach");
  const current = currentResult.data;
  if (current?.status === "submitted") throw new CreatorError("Submitted Approach and opening quote are immutable", 409);
  const retainIdsValue = value?.retain_communication_file_ids;
  const retainIds = retainIdsValue === undefined
    ? (current?.communication_files || []).map(file => file.id)
    : Array.isArray(retainIdsValue) ? retainIdsValue.map(id => text(id, "Communication file id", 80, true))
      : (() => { throw new CreatorError("Communication file IDs must be a list"); })();
  const retainedFiles = (current?.communication_files || []).filter(file => retainIds.includes(file.id));
  if (retainedFiles.length !== new Set(retainIds).size) throw new CreatorError("A saved communication file is no longer attached to this work", 409);
  const communicationFiles = [...retainedFiles, ...uploadedFiles];
  if (communicationFiles.length > 50) throw new CreatorError("Keep the communication file set to 50 files or fewer");
  const expectedRevision = value?.expected_revision == null || value.expected_revision === ""
    ? 0 : Number(value.expected_revision);
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw new CreatorError("Invalid Approach draft revision");
  const saved = await db.rpc("save_creator_work_approach_draft_normalized", {
    p_creator_work_id: workId,
    p_actor_id: actor,
    p_expected_revision: expectedRevision,
    p_approach_payload: normalized.approach_payload,
    p_communication_files: communicationFiles,
    p_content_amount: normalized.content_amount,
    p_ad_rights_amount: normalized.ad_rights_amount
  });
  creatorApproachRpcError(saved.error);
  outcome.persisted = true;
  if (!submit) return saved.data;
  const submitted = await db.rpc("submit_creator_work_approach_normalized", {
    p_creator_work_id: workId, p_actor_id: actor,
    p_expected_revision: saved.data?.revision
  });
  creatorApproachRpcError(submitted.error);
  return submitted.data;
}

async function getCreatorWorkApproachCommunicationFilePath(db, workId, fileId) {
  creatorId(workId);
  const id = text(fileId, "Communication file id", 80, true);
  const approach = checkDb(await db.from("creator_work_approaches")
    .select("status, communication_files").eq("creator_work_id", workId).maybeSingle(), "creatorApproach").data;
  if (!approach) throw new CreatorError("Approach file not found", 404);
  const file = (approach.communication_files || []).find(item => item.id === id);
  if (!file?.path) throw new CreatorError("Approach file not found", 404);
  const resolved = await resolveCreatorDocumentStorage(db, file.storage_bucket || "GlasafeOPS", file.path, "creatorApproach");
  return { ...file, ...resolved, path: resolved.storage_path };
}

function creatorExecutionRpcError(error) {
  if (!error) return;
  if (error.code === "P0002") throw new CreatorError(error.message || "Creator work not found", 404);
  if (error.code === "42501") throw new CreatorError(error.message || "Active employee required", 403);
  if (["23514", "22023", "40001"].includes(error.code)) throw new CreatorError(error.message || "Execution changed; reload this work", 409);
  if (["42P01", "42703", "42883", "PGRST202", "PGRST204", "PGRST205"].includes(error.code)) {
    throw new CreatorError("Execution video links are not ready. Apply creator_v2/066_creator_execution_video_links.sql before saving Execution.", 503);
  }
  throw new CreatorError(error.message || "Creator Execution is unavailable", 500);
}

async function getCreatorWorkExecution(db, workId) {
  creatorId(workId);
  const [executionResult, filesResult] = await Promise.all([
    db.from("creator_work_executions").select("*").eq("creator_work_id", workId).maybeSingle(),
    db.from("creator_work_execution_contract_files")
      .select("id, creator_work_id, storage_bucket, file_name, content_type, file_size_bytes, uploaded_by, uploaded_at")
      .eq("creator_work_id", workId).order("uploaded_at", { ascending: true })
  ]);
  const execution = checkDb(executionResult, "creatorExecution").data;
  const files = checkDb(filesResult, "creatorExecution").data || [];
  return execution ? { ...execution, contract_files: files } : {
    creator_work_id: workId, state: "empty", revision: 0, no_product: false,
    products: [], contract_files: [], dispatch_snapshot: null
  };
}

async function saveCreatorWorkExecutionDraft(db, workId, value, actorId) {
  creatorId(workId);
  const input = objectInput(value, "Execution draft");
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Recorder identity is required", 403);
  const noProduct = input.no_product === true || input.no_product === "true";
  let products = input.products;
  if (typeof products === "string") {
    try { products = JSON.parse(products); } catch { throw new CreatorError("Products must be valid JSON"); }
  }
  if (!Array.isArray(products)) throw new CreatorError("Products must be a list");
  if (products.length > 50) throw new CreatorError("Execution supports up to 50 product rows");
  const productRows = products.filter(row => {
    const product = row && typeof row === "object" ? row : {};
    return String(product.name ?? product.component_name ?? "").trim() !== "";
  }).map((row, index) => {
    const product = objectInput(row, `Product ${index + 1}`);
    const name = text(product.name ?? product.component_name, `Product ${index + 1} name`, 200, true);
    const quantityValue = exactInteger(product.quantity, `Quantity for ${name}`);
    const quantity = quantityValue === null ? null : Number(quantityValue);
    if (!quantity || quantity < 1 || quantity > 1000000) throw new CreatorError(`Quantity for ${name} must be between 1 and 1,000,000`);
    const unitPriceCents = moneyCents(product.unit_price, `Unit price for ${name}`);
    if (unitPriceCents === null || unitPriceCents < 0n) throw new CreatorError(`Enter a non-negative unit price for ${name}`);
    const lineTotalCents = unitPriceCents * BigInt(quantity);
    if (lineTotalCents > 999999999999n) throw new CreatorError(`Line total for ${name} is too large`);
    const source = product.source === "catalog" || product.source === "custom" ? product.source : null;
    return { name, quantity, unit_price: formatMoneyString(unitPriceCents), line_total: formatMoneyString(lineTotalCents), source };
  });
  if (noProduct && productRows.length) throw new CreatorError("No-product work cannot include dispatch products");
  const expectedRevision = input.expected_revision == null || input.expected_revision === "" ? 0 : Number(input.expected_revision);
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw new CreatorError("Invalid Execution draft revision");
  const executionLink = httpUrl(input.execution_link, "Execution Link", false);
  const rawVideoLinks = input.execution_video_links == null ? [] : input.execution_video_links;
  if (!Array.isArray(rawVideoLinks) || rawVideoLinks.length > 20) throw new CreatorError("Execution supports up to 20 video links");
  const executionVideoLinks = rawVideoLinks.map((url, index) => httpUrl(url, `Execution video link ${index + 1}`, true));
  const executionDate = dateOnly(input.execution_date, "Execution Date");
  const dispatchDate = noProduct ? null : dateOnly(input.dispatch_date, "Dispatch Date");
  const dispatchAddress = noProduct ? null : text(input.dispatch_address, "Dispatch address", 1000);
  const courierName = noProduct ? null : text(input.courier_name, "Courier", 120);
  const awb = noProduct ? null : text(input.awb, "AWB", 120);
  const result = await db.rpc("save_creator_work_execution_draft", {
    p_creator_work_id: workId, p_expected_revision: expectedRevision, p_no_product: noProduct,
    p_execution_link: executionLink, p_execution_video_links: executionVideoLinks,
    p_execution_date: executionDate, p_products: productRows,
    p_dispatch_address: dispatchAddress, p_courier_name: courierName, p_awb: awb,
    p_dispatch_date: dispatchDate, p_actor_id: actor
  });
  creatorExecutionRpcError(result.error);
  return result.data;
}

async function addCreatorWorkExecutionContractFiles(db, workId, files, actorId) {
  creatorId(workId);
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Uploader identity is required", 403);
  if (!Array.isArray(files) || !files.length || files.length > 50) throw new CreatorError("Select between 1 and 50 contract files");
  const current = checkDb(await db.from("creator_work_executions").select("state")
    .eq("creator_work_id", workId).maybeSingle(), "creatorExecution").data;
  if (!current || current.state === "confirmed") throw new CreatorError("Save an editable Execution draft before adding contracts", 409);
  const existingFiles = checkDb(await db.from("creator_work_execution_contract_files").select("id")
    .eq("creator_work_id", workId), "creatorExecution").data || [];
  if (existingFiles.length + files.length > 50) throw new CreatorError("Keep the final contract set to 50 files or fewer");
  const rows = files.map(file => ({
    creator_work_id: workId, storage_bucket: text(file.storage_bucket, "Contract storage bucket", 120, true),
    file_name: text(file.file_name, "Contract filename", 255, true),
    storage_path: text(file.storage_path, "Contract storage path", 1000, true),
    content_type: text(file.content_type || "application/octet-stream", "Contract content type", 120, true),
    file_size_bytes: Number(exactInteger(file.file_size_bytes, "Contract file size")), uploaded_by: actor
  }));
  const saved = checkDb(await db.from("creator_work_execution_contract_files").insert(rows)
    .select("id, creator_work_id, storage_bucket, file_name, content_type, file_size_bytes, uploaded_by, uploaded_at"), "creatorExecution").data || [];
  return saved;
}

async function getCreatorWorkExecutionContractPath(db, workId, fileId) {
  creatorId(workId);
  const id = text(fileId, "Contract file id", 80, true);
  const file = checkDb(await db.from("creator_work_execution_contract_files")
    .select("storage_bucket, storage_path").eq("creator_work_id", workId).eq("id", id).maybeSingle(), "creatorExecution").data;
  if (!file?.storage_path) throw new CreatorError("Contract file not found", 404);
  return { ...file, ...await resolveCreatorDocumentStorage(db, file.storage_bucket, file.storage_path, "creatorExecution") };
}

async function confirmCreatorWorkExecution(db, workId, value, actorId) {
  creatorId(workId);
  const input = objectInput(value, "Execution confirmation");
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Recorder identity is required", 403);
  const expectedRevision = Number(input.expected_revision);
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw new CreatorError("Invalid Execution draft revision");
  const executionResult = await db.from("creator_work_executions")
    .select("state, revision, no_product, products")
    .eq("creator_work_id", workId).maybeSingle();
  const execution = checkDb(executionResult, "creatorExecution").data;
  if (!execution || execution.state !== "draft" || execution.revision !== expectedRevision) {
    throw new CreatorError("Execution changed; reload this work before confirming", 409);
  }
  if (!execution.no_product) {
    const products = Array.isArray(execution.products) ? execution.products : [];
    if (products.some(product => !["catalog", "custom"].includes(product?.source))) {
      throw new CreatorError("Choose Catalog or Custom for every existing product before confirming Execution", 409, "EXECUTION_PRODUCT_SOURCE_REQUIRED");
    }
    const catalogProducts = await listDispatchProducts(db);
    const byName = new Map(catalogProducts.map(product => [product.component_name.toLocaleLowerCase(), product]));
    for (const product of products) {
      if (product.source !== "catalog") continue;
      const current = byName.get(String(product.name || "").trim().toLocaleLowerCase());
      const savedPrice = moneyCents(product.unit_price, `Unit price for ${product.name}`);
      const catalogPrice = current ? moneyCents(current.db_price, `Catalog price for ${product.name}`) : null;
      if (!current || savedPrice !== catalogPrice) {
        throw new CreatorError("Catalog prices changed. Review the refreshed product prices and confirm Execution again.", 409, "EXECUTION_CATALOG_PRICE_CHANGED");
      }
    }
  }
  const result = await db.rpc("confirm_creator_work_execution", {
    p_creator_work_id: workId, p_expected_revision: expectedRevision, p_actor_id: actor
  });
  creatorExecutionRpcError(result.error);
  return result.data;
}

function creatorContentRpcError(error) {
  if (!error) return;
  if (error.code === "P0002") throw new CreatorError(error.message || "Content record not found", 404);
  if (error.code === "42501") throw new CreatorError(error.message || "Active employee required", 403);
  if (["23505", "23514", "22023", "40001"].includes(error.code)) throw new CreatorError(error.message || "Content record changed; reload this work", 409);
  if (["42P01", "42703", "42883", "PGRST202", "PGRST204", "PGRST205"].includes(error.code)) {
    throw new CreatorError("Content delivery is not ready. Apply backend/sql/creator_v2/011_creator_content_delivery.sql before using it.", 503);
  }
  throw new CreatorError(error.message || "Creator content history is unavailable", 500);
}

async function getCreatorWorkContent(db, workId) {
  creatorId(workId);
  const [workResult, statusResult, unitsResult] = await Promise.all([
    db.from("creator_works").select("id, work_status, archived_at").eq("id", workId).maybeSingle(),
    db.from("creator_work_content_status").select("creator_work_id, required_units, delivered_units, content_status, unknown_history_units").eq("creator_work_id", workId).maybeSingle(),
    db.from("creator_content_unit_status").select("content_unit_id, creator_work_id, ordinal, label, delivered_on, revisions_requested, revisions_received, revision_outstanding, publication_count, delivery_history_unknown").eq("creator_work_id", workId).order("ordinal", { ascending: true })
  ]);
  const work = checkDb(workResult, "creatorContent").data;
  if (!work) throw new CreatorError("Creator work not found", 404);
  const status = checkDb(statusResult, "creatorContent").data || { creator_work_id: workId, required_units: 0, delivered_units: 0, content_status: "deliverables_unknown", unknown_history_units: 0 };
  const units = checkDb(unitsResult, "creatorContent").data || [];
  const unitIds = units.map(unit => unit.content_unit_id);
  const [eventsResult, publicationsResult] = unitIds.length ? await Promise.all([
    db.from("creator_content_unit_events").select("id, content_unit_id, event_kind, event_date, note, created_by, recorded_at").in("content_unit_id", unitIds).order("recorded_at", { ascending: true }).order("id", { ascending: true }),
    db.from("creator_content_publications").select("id, content_unit_id, publication_url, published_on, created_by, created_at").in("content_unit_id", unitIds).order("published_on", { ascending: true }).order("id", { ascending: true })
  ]) : [{ data: [], error: null }, { data: [], error: null }];
  const events = checkDb(eventsResult, "creatorContent").data || [];
  const publications = checkDb(publicationsResult, "creatorContent").data || [];
  const actorIds = [...new Set([...events.map(row => row.created_by), ...publications.map(row => row.created_by)].filter(Boolean))];
  const actorRows = actorIds.length
    ? checkDb(await db.from("employee_users").select("id, employee_name").in("id", actorIds), "creatorContent").data || []
    : [];
  const actorNames = new Map(actorRows.map(actor => [actor.id, actor.employee_name]));
  const named = rows => rows.map(row => ({ ...row, actor_name: actorNames.get(row.created_by) || (row.created_by ? "Former team member" : "Name not recorded") }));
  const eventsByUnit = new Map();
  for (const event of named(events)) {
    if (!eventsByUnit.has(event.content_unit_id)) eventsByUnit.set(event.content_unit_id, []);
    eventsByUnit.get(event.content_unit_id).push(event);
  }
  const publicationsByUnit = new Map();
  for (const publication of named(publications)) {
    if (!publicationsByUnit.has(publication.content_unit_id)) publicationsByUnit.set(publication.content_unit_id, []);
    publicationsByUnit.get(publication.content_unit_id).push(publication);
  }
  return { work, status, units: units.map(unit => ({
    ...unit, events: eventsByUnit.get(unit.content_unit_id) || [], publications: publicationsByUnit.get(unit.content_unit_id) || []
  })) };
}

function creatorFollowupRpcError(error) {
  if (!error) return;
  if (error.code === "P0002") throw new CreatorError(error.message || "Follow-up not found", 404);
  if (error.code === "42501") throw new CreatorError(error.message || "Active employee required", 403);
  if (["23514", "22023", "22007"].includes(error.code)) throw new CreatorError(error.message || "Follow-up changed; reload this work", 409);
  if (["42P01", "42703", "42883", "PGRST202", "PGRST204", "PGRST205"].includes(error.code)) {
    throw new CreatorError("Work follow-ups are not ready. Apply backend/sql/creator_v2/012_creator_work_followups.sql during cutover.", 503);
  }
  throw new CreatorError(error.message || "Work follow-ups are unavailable", 500);
}

function creatorFollowupCheck(result) {
  creatorFollowupRpcError(result?.error);
  return result?.data;
}

async function listCreatorWorkFollowups(db, workId) {
  creatorId(workId);
  const work = creatorFollowupCheck(await db.from("creator_works").select("id").eq("id", workId).maybeSingle());
  if (!work) throw new CreatorError("Creator work not found", 404);
  const [itemsResult, eventsResult] = await Promise.all([
    db.from("creator_work_followups").select("*").eq("creator_work_id", workId).order("created_at", { ascending: false }),
    db.from("creator_work_followup_events").select("*").eq("creator_work_id", workId).order("occurred_at", { ascending: true }).order("id", { ascending: true })
  ]);
  const items = creatorFollowupCheck(itemsResult) || [];
  const events = creatorFollowupCheck(eventsResult) || [];
  const actorIds = [...new Set([...items.flatMap(row => [row.created_by, row.completed_by, row.removed_by]), ...events.map(row => row.actor_id)].filter(Boolean))];
  const actors = actorIds.length ? creatorFollowupCheck(await db.from("employee_users").select("id, employee_name").in("id", actorIds)) || [] : [];
  const names = new Map(actors.map(row => [row.id, row.employee_name]));
  const namedEvents = events.map(row => ({ ...row, actor_name: names.get(row.actor_id) || "Former team member" }));
  const byItem = new Map();
  for (const event of namedEvents) {
    if (!byItem.has(event.followup_id)) byItem.set(event.followup_id, []);
    byItem.get(event.followup_id).push(event);
  }
  return { data: items.map(row => ({ ...row, created_by_name: names.get(row.created_by) || "Former team member",
    completed_by_name: row.completed_by ? names.get(row.completed_by) || "Former team member" : null,
    events: byItem.get(row.id) || [] })) };
}

async function createCreatorWorkFollowup(db, workId, value, actorId) {
  creatorId(workId); creatorId(actorId);
  const input = objectInput(value, "Follow-up");
  const kind = text(input.item_kind, "Follow-up type", 20, true).toLowerCase();
  if (!["remark", "scheduled"].includes(kind)) throw new CreatorError("Follow-up type must be remark or scheduled");
  const remark = text(input.remark, "Remark", 5000);
  const dueDate = dateOnly(input.next_due_date, "Next follow-up date");
  const result = await db.rpc("create_creator_work_followup", { p_creator_work_id: workId, p_item_kind: kind,
    p_remark: remark, p_contact: text(input.contact, "Contact", 120), p_channel: text(input.channel, "Channel", 60),
    p_due_date: dueDate, p_actor_id: actorId });
  creatorFollowupRpcError(result.error);
  return result.data;
}

async function transitionCreatorWorkFollowup(db, workId, followupId, value, actorId) {
  creatorId(workId); creatorId(followupId); creatorId(actorId);
  const input = objectInput(value, "Follow-up action");
  const action = text(input.action, "Action", 20, true).toLowerCase();
  if (!["edit", "reschedule", "complete", "reopen", "remove"].includes(action)) throw new CreatorError("Invalid follow-up action");
  const payload = {};
  if (action === "edit") {
    for (const key of ["remark", "contact", "channel"]) if (Object.hasOwn(input, key)) {
      payload[key] = text(input[key], key, key === "remark" ? 5000 : 120);
    }
  }
  if (action === "reschedule") payload.next_due_date = dateOnly(input.next_due_date, "Next follow-up date", true);
  const result = await db.rpc("transition_creator_work_followup", { p_creator_work_id: workId, p_followup_id: followupId, p_action: action, p_payload: payload, p_actor_id: actorId });
  creatorFollowupRpcError(result.error);
  return result.data;
}

async function recordCreatorContentUnitEvent(db, workId, unitId, value, actorId) {
  creatorId(workId); creatorId(unitId);
  const input = objectInput(value, "Content event");
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Recorder identity is required", 403);
  const eventKind = text(input.event_kind, "Content event", 30, true)?.toUpperCase();
  if (!["DELIVERED", "FEEDBACK", "REVISION_REQUESTED", "REVISION_RECEIVED"].includes(eventKind)) throw new CreatorError("Choose a supported content event");
  const eventDate = dateOnly(input.event_date, "Content event date", true);
  const note = text(input.note, "Feedback or revision note", 3000);
  if (["FEEDBACK", "REVISION_REQUESTED"].includes(eventKind) && !note) throw new CreatorError("Enter feedback or revision details");
  const result = await db.rpc("record_creator_content_unit_event", {
    p_creator_work_id: workId, p_content_unit_id: unitId, p_event_kind: eventKind,
    p_event_date: eventDate, p_note: note, p_actor_id: actor
  });
  creatorContentRpcError(result.error);
  return result.data;
}

async function addCreatorContentPublication(db, workId, unitId, value, actorId) {
  creatorId(workId); creatorId(unitId);
  const input = objectInput(value, "Publication");
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Recorder identity is required", 403);
  const publicationUrl = httpUrl(input.publication_url, "Publication URL", true);
  const publishedOn = dateOnly(input.published_on, "Publication date", true);
  const result = await db.rpc("add_creator_content_publication", {
    p_creator_work_id: workId, p_content_unit_id: unitId,
    p_publication_url: publicationUrl, p_published_on: publishedOn, p_actor_id: actor
  });
  creatorContentRpcError(result.error);
  return result.data;
}

async function updateCreatorWorkflowNegotiation(db, id, value, actorId = null) {
  const creatorIdValue = creatorId(id);
  const current = checkDb(await db.from("influencers")
    .select("id, quotation, quotation_status, negotiation_decision, negotiation_rounds")
    .eq("id", creatorIdValue)
    .maybeSingle(), "workflowNegotiation");
  if (!current.data) throw new CreatorError("Creator not found", 404);
  if (current.data.quotation_status === "declined" || current.data.negotiation_decision === "rejected") {
    throw new CreatorError("This work was already rejected. Create a new work record to restart negotiations.", 409);
  }
  const payload = normalizeCreatorWorkflowNegotiation(value, current.data.quotation);
  const actor = actorId ? creatorId(actorId) : null;
  const previousRounds = new Map((Array.isArray(current.data.negotiation_rounds) ? current.data.negotiation_rounds : [])
    .map(round => [Number(round?.quotation_number), round]));
  payload.negotiation_rounds = payload.negotiation_rounds.map(round => {
    const previous = previousRounds.get(round.quotation_number);
    const changed = !previous || String(previous.price ?? "") !== String(round.price ?? "") || previous.status !== round.status;
    return { ...round, actor_id: changed ? actor : previous?.actor_id || null };
  });
  const result = checkDb(await db.from("influencers")
    .update(payload)
    .eq("id", creatorIdValue)
    .select("id, negotiated_rate, negotiation_decision, negotiation_next_action, negotiation_rounds, accepted_quotation_number, accepted_quotation_price, negotiation_completed, negotiation_saved_at, payment_available")
    .maybeSingle(), "workflowNegotiation");
  if (!result.data) throw new CreatorError("Creator not found", 404);
  if (payload.negotiation_decision === "team_accepted") {
    const workUpdate = checkDb(await db.from("creator_works")
      .update({ team_response_status: "accepted", team_response_by: actor, team_response_at: payload.negotiation_saved_at })
      .eq("legacy_influencer_id", creatorIdValue).select("id"), "workflowNegotiation");
    if (!(workUpdate.data || []).length) throw new CreatorError("Could not find the linked work to record the team acceptance", 404);
  }
  return result.data;
}

async function confirmCreatorWorkflowNegotiation(db, id, confirmedBy = null) {
  const creatorIdValue = creatorId(id);
  const current = checkDb(await db.from("influencers")
    .select("id, quotation, negotiated_rate, negotiation_decision, negotiation_next_action, negotiation_rounds, accepted_quotation_number, accepted_quotation_price")
    .eq("id", creatorIdValue)
    .maybeSingle(), "workflowNegotiation");
  if (!current.data) throw new CreatorError("Creator not found", 404);
  const firstQuote = quoteMoney(current.data.quotation, "Creator Quotation");
  const isFounderConfirmation = current.data.negotiation_decision === "awaiting_founder_confirmation";
  const isAnshulRequest = current.data.negotiation_decision === "above_closing_rate" && current.data.negotiation_next_action === "send_request_to_anshul";
  if (!isFounderConfirmation && !isAnshulRequest) {
    throw new CreatorError("This quotation is not awaiting Founder review", 409);
  }
  const acceptedPrice = quoteMoney(isAnshulRequest ? current.data.accepted_quotation_price ?? current.data.negotiated_rate : current.data.accepted_quotation_price, "Accepted quotation price");
  const rounds = Array.isArray(current.data.negotiation_rounds) ? current.data.negotiation_rounds : [];
  const matchedPendingRound = rounds.find(round => round?.status === "pending" && Number(round?.price) === Number(acceptedPrice));
  const acceptedNumberRaw = exactInteger(current.data.accepted_quotation_number ?? (isAnshulRequest ? matchedPendingRound?.quotation_number ?? 1 : null), "Accepted quotation number");
  const acceptedRound = rounds.find(round => round?.status === "accepted");
  const acceptedNumber = acceptedNumberRaw === null ? null : Number(acceptedNumberRaw);
  const initialRateAccepted = acceptedNumber === 1 && Number(current.data.negotiated_rate) === Number(acceptedPrice);
  const matchingRound = rounds.find(round => Number(round?.quotation_number) === acceptedNumber && Number(round?.price) === Number(acceptedPrice));
  const laterRoundAccepted = acceptedRound && Number(acceptedRound.quotation_number) === acceptedNumber && Number(acceptedRound.price) === Number(acceptedPrice);
  const laterRoundRequested = matchingRound && matchingRound.status === "pending";
  if (firstQuote === null || acceptedPrice === null || (isFounderConfirmation && (acceptedNumber === null || (!initialRateAccepted && !laterRoundAccepted))) ||
      (isAnshulRequest && ((!initialRateAccepted && !laterRoundRequested) || Number(acceptedPrice) <= Number(firstQuote) * 0.3))) {
    throw new CreatorError("The pending quotation is invalid and cannot be confirmed");
  }
  const confirmedAt = new Date().toISOString();
  const actorId = confirmedBy ? creatorId(confirmedBy) : null;
  const payload = {
    negotiation_decision: "founder_confirmed",
    negotiation_next_action: "execution",
    negotiation_completed: true,
    negotiation_saved_at: confirmedAt,
    founder_confirmed_at: confirmedAt,
    founder_confirmed_by: actorId,
    payment_available: false,
    ...(isAnshulRequest ? {
      accepted_quotation_number: acceptedNumber,
      accepted_quotation_price: acceptedPrice,
      negotiation_rounds: rounds.map(round => Number(round?.quotation_number) === acceptedNumber && Number(round?.price) === Number(acceptedPrice)
        ? { ...round, status: "accepted" }
        : round)
    } : {})
  };
  const result = checkDb(await db.from("influencers")
    .update(payload)
    .eq("id", creatorIdValue)
    .select("id, negotiated_rate, negotiation_decision, negotiation_next_action, negotiation_rounds, accepted_quotation_number, accepted_quotation_price, negotiation_completed, negotiation_saved_at, founder_confirmed_at, founder_confirmed_by, payment_available")
    .maybeSingle(), "workflowNegotiation");
  if (!result.data) throw new CreatorError("Creator not found", 404);
  return result.data;
}

async function rejectCreatorWorkflowNegotiation(db, id, rejectionReason, rejectedBy = null) {
  const reason = text(rejectionReason, "Rejection reason", 1000, true);
  const actorId = rejectedBy ? creatorId(rejectedBy) : null;
  const creatorIdValue = creatorId(id);
  const current = checkDb(await db.from("influencers")
    .select("id, negotiation_decision, negotiation_next_action, negotiation_rounds, accepted_quotation_number")
    .eq("id", creatorIdValue)
    .maybeSingle(), "workflowNegotiation");
  if (!current.data) throw new CreatorError("Creator not found", 404);
  const isFounderConfirmation = current.data.negotiation_decision === "awaiting_founder_confirmation";
  const isAnshulRequest = current.data.negotiation_decision === "above_closing_rate" && current.data.negotiation_next_action === "send_request_to_anshul";
  if (!isFounderConfirmation && !isAnshulRequest) throw new CreatorError("This quotation is not awaiting Founder review", 409);
  const rejectedAt = new Date().toISOString();
  const result = checkDb(await db.from("influencers")
    .update({
      quotation_status: "declined",
      quotation_status_updated_at: rejectedAt,
      rejection_reason: reason,
      rejected_at: rejectedAt,
      rejected_by: actorId,
      rejection_source: "founder",
      negotiation_decision: "rejected",
      negotiation_next_action: null,
      accepted_quotation_number: null,
      accepted_quotation_price: null,
      negotiation_completed: false,
      negotiation_saved_at: rejectedAt,
      founder_confirmed_at: null,
      payment_available: false
    })
    .eq("id", creatorIdValue)
    .select("id, quotation_status, quotation_status_updated_at, rejection_reason, rejected_at, rejected_by, rejection_source, negotiated_rate, negotiation_decision, negotiation_next_action, accepted_quotation_number, accepted_quotation_price, negotiation_completed, negotiation_saved_at, founder_confirmed_at, payment_available")
    .maybeSingle(), "workflowNegotiation");
  if (!result.data) throw new CreatorError("Creator not found", 404);
  return result.data;
}

async function rejectCreatorNegotiation(db, id, rejectionReason, rejectedBy = null) {
  const reason = text(rejectionReason, "Rejection reason", 1000, true);
  const actorId = rejectedBy ? creatorId(rejectedBy) : null;
  const creatorIdValue = creatorId(id);
  const current = checkDb(await db.from("influencers")
    .select("id, quotation_status, negotiation_completed, negotiation_decision, execution_saved_at, payment_invoice_path")
    .eq("id", creatorIdValue)
    .maybeSingle(), "workflowNegotiation");
  if (!current.data) throw new CreatorError("Creator not found", 404);
  if (current.data.quotation_status === "declined" || current.data.negotiation_decision === "rejected") {
    throw new CreatorError("This creator has already been rejected", 409);
  }
  if (current.data.negotiation_completed || current.data.execution_saved_at || current.data.payment_invoice_path) {
    throw new CreatorError("Negotiation is already complete and cannot be rejected", 409);
  }

  const rejectedAt = new Date().toISOString();
  const result = checkDb(await db.from("influencers")
    .update({
      quotation_status: "declined",
      quotation_status_updated_at: rejectedAt,
      rejection_reason: reason,
      rejected_at: rejectedAt,
      rejected_by: actorId,
      negotiation_decision: "rejected",
      negotiation_next_action: null,
      accepted_quotation_number: null,
      accepted_quotation_price: null,
      negotiation_completed: false,
      negotiation_saved_at: rejectedAt,
      founder_confirmed_at: null,
      payment_available: false
    })
    .eq("id", creatorIdValue)
    .select("id, quotation_status, quotation_status_updated_at, rejection_reason, rejected_at, rejected_by, rejection_source, negotiated_rate, negotiation_decision, negotiation_next_action, accepted_quotation_number, accepted_quotation_price, negotiation_completed, negotiation_saved_at, founder_confirmed_at, payment_available")
    .maybeSingle(), "workflowNegotiation");
  if (!result.data) throw new CreatorError("Creator not found", 404);
  return result.data;
}

function normalizeCreatorExecution(value, acceptedCreatorCost) {
  const input = objectInput(value, "Execution");
  const noProduct = input.no_product === true || input.no_product === "true";
  if (!noProduct && (!Array.isArray(input.products) || input.products.length < 1 || input.products.length > 50)) {
    throw new CreatorError("Products to dispatch must contain between 1 and 50 rows");
  }
  const productsByName = new Map();
  for (const [index, product] of (noProduct ? [] : input.products).entries()) {
    const row = objectInput(product, `Product ${index + 1}`);
    const componentName = text(row.component_name, `Product ${index + 1}`, 200, true);
    const quantityRaw = exactInteger(row.quantity, `Quantity for ${componentName}`);
    const quantity = quantityRaw === null ? null : Number(quantityRaw);
    if (!quantity || quantity < 1 || quantity > 1000000) {
      throw new CreatorError(`Quantity for ${componentName} must be between 1 and 1,000,000`);
    }
    const key = componentName.toLocaleLowerCase();
    const existing = productsByName.get(key);
    productsByName.set(key, {
      component_name: existing?.component_name || componentName,
      quantity: (existing?.quantity || 0) + quantity
    });
  }
  const creatorCost = exactDecimal(acceptedCreatorCost, "Accepted creator rate", 10, 9999999999.99);
  const advance = exactDecimal(input.advance, "Advance", 10, 9999999999.99);
  if (creatorCost === null || advance === null) {
    throw new CreatorError("Advance and the Founder-approved Creator Cost are required");
  }
  if (Number(creatorCost) > 0 && Number(advance) >= Number(creatorCost)) throw new CreatorError("Advance must be less than the Accepted Creator Rate");
  return {
    execution_no_product: noProduct,
    execution_contract_path: text(input.contract_path, "Contract path", 1000, true),
    execution_contract_file_name: text(input.contract_file_name, "Contract filename", 255, true),
    execution_products: [...productsByName.values()],
    execution_tracking_link: noProduct ? null : httpUrl(input.tracking_link, "Tracking Link", false),
    execution_dispatch_date: noProduct ? null : dateOnly(input.dispatch_date, "Dispatch Date"),
    execution_product_reached_date: noProduct ? null : dateOnly(input.product_reached_date, "Product Reached Date"),
    execution_link: httpUrl(input.execution_link, "Execution Link", false),
    execution_date: dateOnly(input.execution_date, "Execution Date"),
    execution_advance: advance,
    execution_remaining: (Number(creatorCost) - Number(advance)).toFixed(2)
  };
}

function normalizeCreatorPayment(value) {
  const input = objectInput(value, "Payment details");
  const payment = {
    payment_contract_date: dateOnly(input.contract_date, "Date of Execution"),
    payment_terms: text(input.payment_terms, "Payment Terms", 1000),
    payment_unpaid_date: dateOnly(input.unpaid_payment_date, "Date of Payment (Unpaid)"),
    payment_invoice_path: text(input.invoice_path, "Invoice", 1000, true)
  };
  if (Object.hasOwn(input, "unpaid_amount")) {
    payment.execution_remaining = exactDecimal(input.unpaid_amount, "Unpaid Balance", 10, 9999999999.99);
  }
  return payment;
}

async function updateCreatorExecution(db, id, value, outcome = {}) {
  const creatorIdValue = creatorId(id);
  const current = checkDb(await db.from("influencers")
    .select("*")
    .eq("id", creatorIdValue)
    .maybeSingle(), "execution");
  if (!current.data) throw new CreatorError("Creator not found", 404);
  const linkedWorkResult = await db.from("creator_works").select("id")
    .eq("legacy_influencer_id", creatorIdValue).maybeSingle();
  const linkedWork = checkDb(linkedWorkResult, "executionWorkLink").data;
  if (linkedWork) {
    const nativeResult = await db.from("creator_work_executions").select("state")
      .eq("creator_work_id", linkedWork.id).maybeSingle();
    if (!nativeResult.error && nativeResult.data) {
      throw new CreatorError("Use the work-scoped Execution record; it can no longer be edited through the legacy creator form.", 409);
    }
    if (nativeResult.error && !["42P01", "PGRST205"].includes(nativeResult.error.code)) checkDb(nativeResult, "executionWorkLink");
  }
  if (!["founder_confirmed", "team_accepted"].includes(current.data.negotiation_decision) || current.data.negotiation_completed !== true) {
    throw new CreatorError("The deal must be accepted before Execution can be saved", 409);
  }
  const acceptedPrice = quoteMoney(current.data.accepted_quotation_price, "Accepted creator rate");
  const execution = normalizeCreatorExecution({
    ...value,
    contract_path: value.contract_path || current.data.execution_contract_path,
    contract_file_name: value.contract_file_name || current.data.execution_contract_file_name
  }, acceptedPrice);
  const savedAt = new Date().toISOString();
  return saveCreatorAttachmentRow(db.from("influencers")
    .update({ ...execution, execution_saved_at: savedAt })
    .eq("id", creatorIdValue)
    .select("id, founder_confirmed_at, execution_contract_path, execution_contract_file_name, execution_no_product, execution_products, execution_tracking_link, execution_dispatch_date, execution_product_reached_date, execution_link, execution_date, execution_advance, execution_remaining, execution_saved_at"),
    "execution", outcome);
}

function paymentJson(value, name) {
  try { return typeof value === "string" ? JSON.parse(value) : value; }
  catch { throw new CreatorError(`${name} must be valid JSON`); }
}

function adRightsRowsFromInput(value) {
  if (!value || value.ad_rights_entries === undefined) return [];
  const entries = paymentJson(value.ad_rights_entries, "AD Rights entries");
  if (!Array.isArray(entries)) throw new CreatorError("AD Rights entries must be an array");
  return entries;
}

function assertLegacyAdRightsInvoiceUploadsAllowed(current, entryIds, actorId, submittedRows = []) {
  if (!entryIds.length) return;
  if (!actorId || String(current.assigned_team_member_id || "") !== String(actorId)) {
    throw new CreatorError("Only the assigned handler may attach AD Rights invoices", 403);
  }
  const approvals = Array.isArray(current.payment_ad_rights_approval) ? current.payment_ad_rights_approval : [];
  const invoices = Array.isArray(current.payment_ad_rights_invoices) ? current.payment_ad_rights_invoices : [];
  for (const rawId of entryIds) {
    if (typeof rawId !== "string" || !UUID.test(rawId)) throw new CreatorError("Invalid AD Rights invoice entry id");
    const id = rawId.toLowerCase();
    const submitted = submittedRows.find(row => row?.entry_id?.toLowerCase() === id);
    if (!submitted) throw new CreatorError("Invoice upload has no matching AD Rights entry");
    const directApproval = approvals.find(row => row.entry_id?.toLowerCase() === id);
    const sameValueRows = submitted
      ? invoices.filter(row => moneyCents(row.rate, "AD Rights rate") === moneyCents(submitted.rate, "AD Rights rate") && String(row.months) === String(submitted.months))
      : [];
    const sameValueSubmittedRows = submitted
      ? submittedRows.filter(row => moneyCents(row.rate, "AD Rights rate") === moneyCents(submitted.rate, "AD Rights rate") && String(row.months) === String(submitted.months))
      : [];
    const legacyApprovals = !directApproval && submitted && Object.hasOwn(submitted, "legacy_index")
      ? approvals.filter(row => moneyCents(row.rate, "AD Rights rate") === moneyCents(submitted.rate, "AD Rights rate") && String(row.months) === String(submitted.months))
      : [];
    const linkedApproval = !directApproval && sameValueRows.length === 1 && sameValueSubmittedRows.length === 1
      ? approvals.find(row => row.entry_id?.toLowerCase() === sameValueRows[0].entry_id?.toLowerCase())
      : null;
    const approval = directApproval || linkedApproval || (legacyApprovals.length === 1 ? legacyApprovals[0] : null);
    if (approval?.status === "approved") {
      throw new CreatorError("Founder-approved AD Rights invoice sets are immutable", 409);
    }
    if (invoices.some(row => row.entry_id?.toLowerCase() === id && row.invoice_path)) {
      throw new CreatorError("Ask the Founder to delete the current invoice before attaching a replacement", 409);
    }
    if (sameValueRows.some(row => row.invoice_path) && sameValueSubmittedRows.length === 1 &&
        !sameValueRows.some(row => row.entry_id?.toLowerCase() === id)) {
      throw new CreatorError("Ask the Founder to delete the current invoice before attaching a replacement", 409);
    }
  }
}

async function assertLegacyAdRightsInvoiceUploadsAllowedForCreator(db, id, entryIds, actorId, value) {
  if (!entryIds.length) return;
  const current = checkDb(await db.from("influencers")
    .select("id, assigned_team_member_id, payment_ad_rights_invoices, payment_ad_rights_approval")
    .eq("id", creatorId(id)).maybeSingle(), "payment");
  if (!current.data) throw new CreatorError("Creator not found", 404);
  assertLegacyAdRightsInvoiceUploadsAllowed(current.data, entryIds, actorId, adRightsRowsFromInput(value));
}

function prepareAdRightsInvoices(value, current, uploads = {}) {
  const amounts = normalizePaymentAdRights(value, current);
  if (value.ad_rights_invoice_version === undefined) {
    if (Object.keys(uploads).length || (amounts.provided && amounts.value !== (current.payment_ad_rights ?? null))) {
      throw new CreatorError("Reload Payment to save AD Rights with invoices", 409);
    }
    return { amounts, invoices: undefined };
  }
  if (value.ad_rights_invoice_version !== "1") throw new CreatorError("Unsupported AD Rights invoice version");
  const baseline = objectInput(paymentJson(value.ad_rights_baseline, "AD Rights baseline"), "AD Rights baseline");
  if (!Object.hasOwn(baseline, "amounts") || !Object.hasOwn(baseline, "invoices")) throw new CreatorError("AD Rights baseline requires amounts and invoices");
  if (baseline.amounts !== (current.payment_ad_rights ?? null) ||
      !isDeepStrictEqual(baseline.invoices ?? [], current.payment_ad_rights_invoices ?? [])) {
    throw new CreatorError("AD Rights changed; reload Payment before saving", 409);
  }
  const entries = paymentJson(value.ad_rights_entries, "AD Rights entries");
  if (!Array.isArray(entries) || entries.length > 50) throw new CreatorError("AD Rights entries must contain 50 records or fewer");
  const lockedApprovalEntries = (current.payment_ad_rights_approval || []).filter(entry => entry.status === "approved" || entry.status === "pending");
  const existing = current.payment_ad_rights_invoices;
  if (existing != null && !Array.isArray(existing)) throw new CreatorError("Invalid saved AD Rights metadata", 409);
  const legacy = (current.payment_ad_rights || "").split(";").filter(Boolean);
  for (const lockedApproval of lockedApprovalEntries) {
    let submitted = entries.find(entry => entry.entry_id?.toLowerCase() === lockedApproval.entry_id?.toLowerCase());
    if (!submitted) {
      const sameApprovedValue = item => moneyCents(item.rate, "AD Rights rate") === moneyCents(lockedApproval.rate, "AD Rights rate") && String(item.months) === String(lockedApproval.months);
      const approvalCount = lockedApprovalEntries.filter(sameApprovedValue).length;
      if (approvalCount === 1 && Array.isArray(existing) && existing.length) {
        const matchingSaved = existing.filter(sameApprovedValue);
        if (matchingSaved.length === 1) submitted = entries.find(entry => entry.entry_id?.toLowerCase() === matchingSaved[0].entry_id?.toLowerCase());
      } else if (approvalCount === 1 && (!Array.isArray(existing) || existing.length === 0)) {
        const matchingLegacy = legacy.map((item, index) => ({ item, index, match: /^(\d+(?:\.\d{1,2})?)\*(\d+)=/.exec(item) })).filter(row => row.match &&
          moneyCents(row.match[1], "AD Rights rate") === moneyCents(lockedApproval.rate, "AD Rights rate") && row.match[2] === String(lockedApproval.months));
        if (matchingLegacy.length === 1) submitted = entries.find(entry => entry.legacy_index === matchingLegacy[0].index);
      }
    }
    if (!submitted || moneyCents(submitted.rate, "AD Rights rate") !== moneyCents(lockedApproval.rate, "AD Rights rate") || String(submitted.months) !== String(lockedApproval.months)) {
      throw new CreatorError(lockedApproval.status === "pending"
        ? "AD Rights values cannot be changed while awaiting Founder approval"
        : "Founder-approved AD Rights rows cannot be removed or changed", 409);
    }
  }
  for (const savedInvoice of (existing || []).filter(entry => entry.invoice_path)) {
    let submitted = entries.find(entry => entry.entry_id?.toLowerCase() === savedInvoice.entry_id?.toLowerCase());
    if (!submitted) {
      const matchingSaved = (existing || []).filter(entry => moneyCents(entry.rate, "AD Rights rate") === moneyCents(savedInvoice.rate, "AD Rights rate") && String(entry.months) === String(savedInvoice.months));
      const matchingSubmitted = entries.filter(entry => moneyCents(entry.rate, "AD Rights rate") === moneyCents(savedInvoice.rate, "AD Rights rate") && String(entry.months) === String(savedInvoice.months));
      if (matchingSaved.length === 1 && matchingSubmitted.length === 1) submitted = matchingSubmitted[0];
    }
    if (!submitted || moneyCents(submitted.rate, "AD Rights rate") !== moneyCents(savedInvoice.rate, "AD Rights rate") || String(submitted.months) !== String(savedInvoice.months)) {
      throw new CreatorError("AD Rights rows with saved invoices cannot be removed or changed", 409);
    }
  }
  const oldRows = new Map((existing || []).map(row => [row.entry_id?.toLowerCase(), row]));
  const usedIds = new Set();
  const usedIndices = new Set();
  const invoices = entries.map(row => {
    if (typeof row.entry_id !== "string" || !UUID.test(row.entry_id)) throw new CreatorError("AD Rights entry_id must be a UUID");
    const id = row.entry_id.toLowerCase();
    if (usedIds.has(id)) throw new CreatorError("Duplicate AD Rights entry_id");
    usedIds.add(id);
    const retained = oldRows.get(id);
    const approvalEntries = Array.isArray(current.payment_ad_rights_approval) ? current.payment_ad_rights_approval : [];
    const directApproval = approvalEntries.find(entry => entry.entry_id?.toLowerCase() === id);
    const matchingSaved = (existing || []).filter(entry => moneyCents(entry.rate, "AD Rights rate") === moneyCents(row.rate, "AD Rights rate") && String(entry.months) === String(row.months));
    const matchingSubmitted = entries.filter(entry => moneyCents(entry.rate, "AD Rights rate") === moneyCents(row.rate, "AD Rights rate") && String(entry.months) === String(row.months));
    const legacyApprovalMatches = !directApproval && Object.hasOwn(row, "legacy_index")
      ? approvalEntries.filter(entry => moneyCents(entry.rate, "AD Rights rate") === moneyCents(row.rate, "AD Rights rate") && String(entry.months) === String(row.months))
      : [];
    const matchedSavedApproval = !directApproval && matchingSaved.length === 1 && matchingSubmitted.length === 1
      ? approvalEntries.find(entry => entry.entry_id?.toLowerCase() === matchingSaved[0].entry_id?.toLowerCase())
      : null;
    const approval = directApproval || matchedSavedApproval || (legacyApprovalMatches.length === 1 ? legacyApprovalMatches[0] : null);
    if (approval?.status === "approved" && (moneyCents(approval.rate, "AD Rights rate") !== moneyCents(row.rate, "AD Rights rate") || String(approval.months) !== String(row.months))) {
      throw new CreatorError("Founder-approved AD Rights values cannot be changed", 409);
    }
    let verifiedLegacy = false;
    if (Object.hasOwn(row, "legacy_index")) {
      const index = row.legacy_index;
      if ((existing != null && existing.length > 0) || !Number.isInteger(index) || index < 0 || index >= legacy.length || usedIndices.has(index)) {
        throw new CreatorError("Invalid AD Rights legacy_index");
      }
      usedIndices.add(index);
      verifiedLegacy = true;
    }
    // Never accept invoice metadata or storage paths from the request body.
    if (uploads[id] && approval?.status === "approved") throw new CreatorError("Founder-approved AD Rights invoice sets are immutable", 409);
    if (uploads[id] && (retained?.invoice_path || (!retained && matchingSaved.length === 1 && matchingSubmitted.length === 1 && matchingSaved[0].invoice_path))) {
      throw new CreatorError("Ask the Founder to delete the current invoice before attaching a replacement", 409);
    }
    const invoice = uploads[id] || (retained?.invoice_path ? {
      path: retained.invoice_path, file_name: retained.file_name, content_type: retained.content_type
    } : null);
    if ((!invoice && !retained && !verifiedLegacy) && approval?.status === "approved") throw new CreatorError("Approved AD Rights rows cannot be changed", 409);
    return {
      entry_id: id,
      rate: formatMoneyString(moneyCents(row.rate, "AD Rights rate")),
      months: String(BigInt(row.months)),
      invoice_path: invoice?.path || null,
      file_name: invoice?.file_name || null,
      content_type: invoice?.content_type || null,
      invoice_deletion_history: retained?.invoice_deletion_history || []
    };
  });
  if (Object.keys(uploads).some(id => !usedIds.has(id))) throw new CreatorError("Invoice upload has no matching AD Rights entry");
  for (const [savedAmounts, savedInvoices] of [[current.payment_ad_rights, existing], [amounts.value, invoices]]) {
    if (encodeURIComponent(JSON.stringify(savedInvoices ?? null)).length + encodeURIComponent(savedAmounts || "").length > 6000) {
      throw new CreatorError("AD Rights invoice metadata exceeds the save limit; use fewer rows or shorter filenames");
    }
  }
  return { amounts, invoices };
}

async function updateCreatorPayment(db, id, value, uploads = {}, outcome = {}, actorId = null) {
  outcome.cleanupSafe = true; // Until the write starts, these new paths cannot be referenced.
  const creatorIdValue = creatorId(id);
  const current = checkDb(await db.from("influencers")
    .select("*")
    .eq("id", creatorIdValue)
    .maybeSingle(), "payment");
  if (!current.data) throw new CreatorError("Creator not found", 404);
  await rejectLegacyPaymentForModernWork(db, creatorIdValue);
  if (!current.data.execution_saved_at) {
    throw new CreatorError("Execution must be saved before Payment details", 409);
  }
  if (!current.data.execution_contract_path) {
    throw new CreatorError("Execution contract must be saved before Payment details", 409);
  }
  assertLegacyAdRightsInvoiceUploadsAllowed(current.data, Object.keys(uploads), actorId, adRightsRowsFromInput(value));
  const prepared = prepareAdRightsInvoices(value, current.data, uploads);
  const adRights = prepared.amounts;
  const payment = normalizeCreatorPayment({
    ...value,
    contract_date: current.data.execution_date || value.contract_date || current.data.payment_contract_date,
    invoice_path: value.invoice_path || current.data.payment_invoice_path
  });
  if (adRights.provided) payment.payment_ad_rights = adRights.value;
  if (prepared.invoices !== undefined) payment.payment_ad_rights_invoices = prepared.invoices;
  let update = db.from("influencers").update(payment).eq("id", creatorIdValue);
  if (adRights.provided || prepared.invoices !== undefined) {
    // Exact JSONB equality, not containment: ordering and removals matter.
    for (const column of ["payment_ad_rights", "payment_ad_rights_invoices", "payment_ad_rights_approval"]) {
      const baseline = current.data[column] ?? null;
      update = baseline === null ? update.is(column, null)
        : update.eq(column, column === "payment_ad_rights" ? baseline : JSON.stringify(baseline));
    }
  }
  outcome.cleanupSafe = false;
  const result = checkDb(await update
    .select("id, execution_contract_path, execution_remaining, payment_contract_date, payment_terms, payment_unpaid_date, payment_invoice_path, payment_ad_rights, payment_ad_rights_invoices, payment_ad_rights_approval")
    .maybeSingle(), "payment");
  if (!result.data) {
    outcome.cleanupSafe = true; // A successful zero-row CAS did not attach any uploads.
    throw new CreatorError("AD Rights changed; reload Payment before saving", 409);
  }
  if (adRights.provided && (result.data.payment_ad_rights ?? null) !== adRights.value) {
    throw new CreatorError("Payment was saved, but the AD Rights value was not persisted", 500);
  }
  if (prepared.invoices !== undefined && !isDeepStrictEqual(result.data.payment_ad_rights_invoices, prepared.invoices)) {
    throw new CreatorError("Payment save returned unexpected AD Rights metadata; reload before retrying", 500);
  }
  return result.data;
}

async function updateCreatorAdRights(db, id, value, uploads = {}, outcome = {}, actorId = null) {
  outcome.cleanupSafe = true;
  const creatorIdValue = creatorId(id);
  const current = checkDb(await db.from("influencers")
    .select("id, assigned_team_member_id, payment_ad_rights, payment_ad_rights_invoices, payment_ad_rights_approval")
    .eq("id", creatorIdValue).maybeSingle(), "payment");
  if (!current.data) throw new CreatorError("Creator not found", 404);

  const baseline = objectInput(paymentJson(value.ad_rights_baseline, "AD Rights baseline"), "AD Rights baseline");
  if (!Object.hasOwn(baseline, "approvals") || !isDeepStrictEqual(baseline.approvals ?? [], current.data.payment_ad_rights_approval ?? [])) {
    throw new CreatorError("AD Rights approval state changed; reload before saving", 409);
  }
  const prepared = prepareAdRightsInvoices(value, current.data, uploads);
  if (!prepared.amounts.provided || prepared.invoices === undefined) throw new CreatorError("AD Rights entries were not provided");
  assertLegacyAdRightsInvoiceUploadsAllowed(current.data, Object.keys(uploads), actorId, adRightsRowsFromInput(value));

  let update = db.from("influencers").update({
    payment_ad_rights: prepared.amounts.value,
    payment_ad_rights_invoices: prepared.invoices
  }).eq("id", creatorIdValue);
  update = current.data.payment_ad_rights == null
    ? update.is("payment_ad_rights", null)
    : update.eq("payment_ad_rights", current.data.payment_ad_rights);
  update = current.data.payment_ad_rights_invoices == null
    ? update.is("payment_ad_rights_invoices", null)
    : update.eq("payment_ad_rights_invoices", JSON.stringify(current.data.payment_ad_rights_invoices));
  update = current.data.payment_ad_rights_approval == null
    ? update.is("payment_ad_rights_approval", null)
    : update.eq("payment_ad_rights_approval", JSON.stringify(current.data.payment_ad_rights_approval));

  outcome.cleanupSafe = false;
  const result = checkDb(await update
    .select("id, payment_ad_rights, payment_ad_rights_invoices, payment_ad_rights_approval")
    .maybeSingle(), "payment");
  if (!result.data) {
    outcome.cleanupSafe = true;
    throw new CreatorError("AD Rights changed; reload before saving", 409);
  }
  if ((result.data.payment_ad_rights ?? null) !== prepared.amounts.value ||
      !isDeepStrictEqual(result.data.payment_ad_rights_invoices, prepared.invoices)) {
    throw new CreatorError("AD Rights were saved with unexpected values; reload before retrying", 500);
  }
  return result.data;
}

async function getCreatorAdRightsInvoice(db, id, entryId) {
  if (typeof entryId !== "string" || !UUID.test(entryId)) throw new CreatorError("Invalid AD Rights entry id");
  const creator = await getLegacyCreatorSnapshot(db, creatorId(id), "payment document");
  const invoice = creator.payment_ad_rights_invoices?.find(row => row.entry_id?.toLowerCase() === entryId.toLowerCase());
  if (!invoice?.invoice_path) throw new CreatorError("AD Rights invoice not found", 404);
  const resolved = await resolveCreatorDocumentStorage(db, "creator-ad-rights-invoices", invoice.invoice_path, "AD Rights invoice");
  return { ...invoice, ...resolved, path: resolved.storage_path };
}

async function deleteCreatorAdRightsInvoice(db, id, entryId, actorId, actorRole = null) {
  if (actorRole !== "ADMIN") throw new CreatorError("Only the Founder can delete AD Rights invoices", 403);
  if (typeof entryId !== "string" || !UUID.test(entryId)) throw new CreatorError("Invalid AD Rights entry id");
  const creatorIdValue = creatorId(id);
  const current = checkDb(await db.from("influencers")
    .select("id, payment_ad_rights_invoices, payment_ad_rights_approval")
    .eq("id", creatorIdValue).maybeSingle(), "payment");
  if (!current.data) throw new CreatorError("Creator not found", 404);
  const invoices = Array.isArray(current.data.payment_ad_rights_invoices) ? current.data.payment_ad_rights_invoices : [];
  const entry = invoices.find(row => row.entry_id?.toLowerCase() === entryId.toLowerCase());
  if (!entry?.invoice_path) throw new CreatorError("AD Rights invoice not found", 404);
  const approvals = Array.isArray(current.data.payment_ad_rights_approval) ? current.data.payment_ad_rights_approval : [];
  const approval = approvals.find(row => row.entry_id?.toLowerCase() === entryId.toLowerCase());
  if (approval?.status === "approved") throw new CreatorError("Founder-approved AD Rights invoice sets are immutable", 409);
  const at = new Date().toISOString();
  const updatedInvoices = invoices.map(row => row.entry_id?.toLowerCase() === entryId.toLowerCase()
    ? {
        ...row,
        invoice_path: null,
        file_name: null,
        content_type: null,
        invoice_deletion_history: [...(Array.isArray(row.invoice_deletion_history) ? row.invoice_deletion_history : []), {
          invoice_path: row.invoice_path,
          file_name: row.file_name || null,
          content_type: row.content_type || null,
          deleted_at: at,
          deleted_by: actorId || null
        }]
      }
    : row);
  let update = db.from("influencers").update({ payment_ad_rights_invoices: updatedInvoices }).eq("id", creatorIdValue);
  update = current.data.payment_ad_rights_invoices == null
    ? update.is("payment_ad_rights_invoices", null)
    : update.eq("payment_ad_rights_invoices", JSON.stringify(current.data.payment_ad_rights_invoices));
  update = current.data.payment_ad_rights_approval == null
    ? update.is("payment_ad_rights_approval", null)
    : update.eq("payment_ad_rights_approval", JSON.stringify(current.data.payment_ad_rights_approval));
  const saved = checkDb(await update.select("id").maybeSingle(), "payment");
  if (!saved.data) throw new CreatorError("AD Rights changed or was approved; reload before deleting the invoice", 409);
  return {
    storage_path: entry.invoice_path,
    storage_bucket: "creator-ad-rights-invoices",
    file_name: entry.file_name || null,
    deleted_at: at,
    deleted_by: actorId || null
  };
}

async function requestAdRightsApproval(db, id, value, actorId) {
  const creatorIdValue = creatorId(id);
  const input = objectInput(value, "AD Rights approval request");
  if (typeof input.entry_id !== "string" || !UUID.test(input.entry_id)) throw new CreatorError("Invalid AD Rights row");
  const rate = exactDecimal(input.rate, "AD Rights rate", 10, 9999999999.99);
  const months = exactInteger(input.months, "Number of Months");
  if (rate === null || months === null || BigInt(months) < 1n) throw new CreatorError("Enter a valid rate and number of months");
  const current = checkDb(await db.from("influencers").select("id, payment_ad_rights, payment_ad_rights_invoices, payment_ad_rights_approval").eq("id", creatorIdValue).maybeSingle(), "payment");
  if (!current.data) throw new CreatorError("Creator not found", 404);
  const entries = Array.isArray(current.data.payment_ad_rights_approval) ? current.data.payment_ad_rights_approval : [];
  const entryId = input.entry_id.toLowerCase();
  const prior = entries.find(item => item.entry_id?.toLowerCase() === entryId);
  if (prior?.status === "approved") throw new CreatorError("Founder-approved AD Rights values are locked", 409);
  if (prior?.status === "pending") throw new CreatorError("This AD Rights row is already awaiting Founder approval", 409);
  const rateCents = moneyCents(rate, "AD Rights rate");
  const savedEntry = (current.data.payment_ad_rights_invoices || []).find(item => item.entry_id?.toLowerCase() === entryId);
  if (!savedEntry || moneyCents(savedEntry.rate, "AD Rights rate") !== rateCents || String(savedEntry.months) !== String(months)) {
    throw new CreatorError("Save this AD Rights row before requesting Founder approval", 409);
  }
  const approval = { entry_id: entryId, rate: formatMoneyString(rateCents), months, total: formatMoneyString(rateCents * BigInt(months)), status: "pending", requested_at: new Date().toISOString(), requested_by: actorId || null, decided_at: null, decided_by: null };
  const next = [...entries.filter(item => item.entry_id?.toLowerCase() !== entryId), approval];
  let update = db.from("influencers").update({ payment_ad_rights_approval: next }).eq("id", creatorIdValue);
  update = current.data.payment_ad_rights == null ? update.is("payment_ad_rights", null) : update.eq("payment_ad_rights", current.data.payment_ad_rights);
  update = current.data.payment_ad_rights_invoices == null ? update.is("payment_ad_rights_invoices", null) : update.eq("payment_ad_rights_invoices", JSON.stringify(current.data.payment_ad_rights_invoices));
  update = current.data.payment_ad_rights_approval == null
    ? update.is("payment_ad_rights_approval", null)
    : update.eq("payment_ad_rights_approval", JSON.stringify(current.data.payment_ad_rights_approval));
  const saved = checkDb(await update
    .select("id, payment_ad_rights_approval").maybeSingle(), "payment");
  if (!saved.data) throw new CreatorError("Could not save AD Rights approval request", 500);
  return saved.data;
}

async function listAdRightsApprovals(db) {
  const result = checkDb(await db.from("creator_legacy_latest_source_snapshot")
    .select("source_id, event_kind, source_row")
    .eq("source_table", "influencers"), "payment");
  const creators = (result.data || [])
    .filter(snapshot => snapshot?.event_kind !== "deleted" && snapshot?.source_row)
    .map((snapshot, inputIndex) => ({
      id: snapshot.source_id,
      name: snapshot.source_row.name,
      execution_link: snapshot.source_row.execution_link,
      payment_ad_rights_approval: snapshot.source_row.payment_ad_rights_approval,
      created_at: snapshot.source_row.created_at,
      inputIndex,
      createdAtMicros: timestampEpochMicros(snapshot.source_row.created_at)
    }))
    .sort((left, right) => {
      if (left.createdAtMicros === null || right.createdAtMicros === null) {
        if (left.createdAtMicros === right.createdAtMicros) return left.inputIndex - right.inputIndex;
        return left.createdAtMicros === null ? -1 : 1; // PostgreSQL DESC defaults to NULLS FIRST.
      }
      if (left.createdAtMicros === right.createdAtMicros) return left.inputIndex - right.inputIndex;
      return left.createdAtMicros > right.createdAtMicros ? -1 : 1;
    });
  return creators.flatMap(creator => (creator.payment_ad_rights_approval || [])
    .filter(entry => entry.status === "pending").map(entry => ({ ...entry, creator_id: creator.id, creator_name: creator.name, execution_link: creator.execution_link || null })));
}

async function decideAdRightsApproval(db, id, value, actorId) {
  const creatorIdValue = creatorId(id);
  const input = objectInput(value, "AD Rights decision");
  if (!UUID.test(String(input.entry_id || "")) || !["approve", "reject"].includes(input.action)) throw new CreatorError("Invalid AD Rights decision");
  const current = checkDb(await db.from("influencers").select("id, payment_ad_rights_approval").eq("id", creatorIdValue).maybeSingle(), "payment");
  if (!current.data) throw new CreatorError("Creator not found", 404);
  const entries = Array.isArray(current.data.payment_ad_rights_approval) ? current.data.payment_ad_rights_approval : [];
  const entryId = input.entry_id.toLowerCase();
  const prior = entries.find(entry => entry.entry_id?.toLowerCase() === entryId);
  if (!prior || prior.status !== "pending") throw new CreatorError("This AD Rights request is no longer pending", 409);
  const next = entries.map(entry => entry.entry_id?.toLowerCase() === entryId
    ? { ...entry, status: input.action === "approve" ? "approved" : "rejected", decided_at: new Date().toISOString(), decided_by: actorId || null }
    : entry);
  const saved = checkDb(await db.from("influencers").update({ payment_ad_rights_approval: next }).eq("id", creatorIdValue).eq("payment_ad_rights_approval", JSON.stringify(entries))
    .select("id, payment_ad_rights_approval").maybeSingle(), "payment");
  if (!saved.data) throw new CreatorError("Could not save the AD Rights decision", 500);
  return saved.data;
}

async function getCreatorPaymentDocumentPath(db, id, documentType) {
  const creatorIdValue = creatorId(id);
  const column = documentType === "contract"
    ? "execution_contract_path"
    : documentType === "invoice"
      ? "payment_invoice_path"
      : null;
  if (!column) throw new CreatorError("Payment document must be contract or invoice");
  const creator = await getLegacyCreatorSnapshot(db, creatorIdValue, "payment document");
  if (!creator[column]) throw new CreatorError("Payment document not found", 404);
  return resolveCreatorDocumentStorage(db, "GlasafeOPS", creator[column], "payment document");
}

async function markCreatorPaymentDone(db, id) {
  const idValue = creatorId(id);
  await rejectLegacyPaymentForModernWork(db, idValue);
  const current = checkDb(await db.from("influencers").select("id, execution_saved_at, execution_contract_path, payment_invoice_path, payment_done_at").eq("id", idValue).maybeSingle(), "payment");
  if (!current.data) throw new CreatorError("Creator not found", 404);
  if (!current.data.execution_saved_at || !current.data.execution_contract_path || !current.data.payment_invoice_path) throw new CreatorError("Save the Execution details and invoice before marking Payment done", 409);
  if (current.data.payment_done_at) return current.data;
  const timestamp = new Date().toISOString();
  const saved = checkDb(await db.from("influencers").update({ payment_done_at: timestamp }).eq("id", idValue).is("payment_done_at", null).select("id, payment_done_at").maybeSingle(), "payment");
  if (!saved.data) throw new CreatorError("Payment status changed; reload this work", 409);
  return saved.data;
}

async function rejectLegacyPaymentForModernWork(db, legacyId) {
  const result = await db.from("creator_works").select("id, accepted_offer_id")
    .eq("legacy_influencer_id", legacyId).maybeSingle();
  if (result.error && ["42703", "PGRST204", "PGRST205", "42P01"].includes(result.error.code)) return null;
  const work = checkDb(result, "creatorPayable").data;
  if (work?.accepted_offer_id) {
    throw new CreatorError("Use the work's approved installment payable for payment and settlement", 409);
  }
  return work;
}

async function getCreatorExecutionContractPath(db, id) {
  const creatorIdValue = creatorId(id);
  const creator = await getLegacyCreatorSnapshot(db, creatorIdValue, "execution contract");
  if (!creator.execution_contract_path) throw new CreatorError("Execution contract not found", 404);
  return resolveCreatorDocumentStorage(db, "GlasafeOPS", creator.execution_contract_path, "execution contract");
}

async function getCreatorApproachCommunicationFilePath(db, id, fileId) {
  const creatorIdValue = creatorId(id);
  const requestedFileId = text(fileId, "Communication file id", 80, true);
  const creator = await getLegacyCreatorSnapshot(db, creatorIdValue, "approach communication file");
  const file = Array.isArray(creator.approach_communication_files)
    ? creator.approach_communication_files.find(item => item?.id === requestedFileId)
    : null;
  if (!file?.path) throw new CreatorError("Communication file not found", 404);
  const resolved = await resolveCreatorDocumentStorage(db, file.storage_bucket || "GlasafeOPS", file.path, "approach communication file");
  return { ...file, ...resolved, path: resolved.storage_path };
}

async function archiveCreatorProfile(db, profileId, actorId, reason = null) {
  creatorId(profileId);
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Archiving employee identity is required", 403);
  const result = await db.rpc("archive_creator_profile", {
    p_creator_profile_id: profileId, p_actor_id: actor, p_reason: text(reason, "Archive reason", 1000)
  });
  if (result.error?.code === "P0002") throw new CreatorError(result.error.message || "Creator profile not found", 404);
  if (result.error?.code === "42501") throw new CreatorError(result.error.message || "Active employee required", 403);
  if (["23514", "22023"].includes(result.error?.code)) throw new CreatorError(result.error.message || "Creator profile cannot be archived", 409);
  return checkDb(result, "archiveCreatorProfile").data;
}

async function transitionCreatorWorkHold(db, workId, action, actorId) {
  creatorId(workId);
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Assigned handler identity is required", 403);
  const normalizedAction = text(action, "Hold action", 20, true)?.toLowerCase();
  if (!["hold", "release"].includes(normalizedAction)) throw new CreatorError("Choose hold or release");
  const result = await db.rpc("transition_creator_work_hold", {
    p_creator_work_id: workId, p_action: normalizedAction, p_actor_id: actor
  });
  if (result.error?.code === "P0002") throw new CreatorError(result.error.message || "Creator work not found", 404);
  if (result.error?.code === "42501") throw new CreatorError(result.error.message || "Only the current assigned handler may change this work hold", 403);
  if (["23514", "22023", "40001"].includes(result.error?.code)) throw new CreatorError(result.error.message || "Work hold could not be changed", 409);
  return checkDb(result, "transitionCreatorWorkHold").data;
}

async function deleteCreator(db, id, actorId, reason = null) {
  creatorId(id);
  const actor = actorId ? creatorId(actorId) : null;
  if (!actor) throw new CreatorError("Archiving employee identity is required", 403);
  const result = await db.rpc("archive_legacy_creator", { p_influencer_id: id, p_actor_id: actor, p_reason: text(reason, "Archive reason", 1000) });
  if (result.error?.code === "P0002") throw new CreatorError(result.error.message || "Creator profile not found", 404);
  if (result.error?.code === "42501") throw new CreatorError(result.error.message || "Active employee required", 403);
  if (["23514", "22023"].includes(result.error?.code)) throw new CreatorError(result.error.message || "Creator profile cannot be archived", 409);
  return result.data;
}

async function getCreatorMetrics(db) {
  const result = checkDb(await db.rpc("get_influencer_metrics"), "metrics");
  return result.data;
}

async function updateCreatorMetrics(db, id, value) {
  creatorId(id);
  const input = objectInput(value, "Creator metrics");
  const ads = runningAds(input.ads_running_currently, true);
  const profileById = checkDb(await db.from("creator_profiles").select("id, merged_into_creator_profile_id")
    .eq("id", id).maybeSingle(), "metrics").data;
  const work = profileById ? null : checkDb(await db.from("creator_works").select("creator_profile_id")
    .eq("legacy_influencer_id", id).maybeSingle(), "metrics").data;
  if (!profileById && !work?.creator_profile_id) {
    throw new CreatorError("No normalized work mapping exists for this Creator record", 409);
  }
  const identity = profileById || (work?.creator_profile_id
    ? checkDb(await db.from("creator_profiles").select("id, merged_into_creator_profile_id")
      .eq("id", work.creator_profile_id).maybeSingle(), "metrics").data
    : null);
  if (!identity) throw new CreatorError("Normalized creator profile not found", 404);
  const canonicalProfileId = identity.merged_into_creator_profile_id || identity.id;
  const result = checkDb(await db.from("creator_profiles")
    .update({ ads_running_currently: Number(ads) })
    .eq("id", canonicalProfileId)
    .is("merged_into_creator_profile_id", null)
    .select("id, ads_running_currently").maybeSingle(), "metrics");
  if (!result.data) throw new CreatorError("Normalized creator profile not found", 404);
  return result.data;
}

function normalizeAcceptedDetails(value) {
  const input = objectInput(value, "Accepted creator details");
  const activeAdLink = text(input.active_ad_link, "Active ad link", 500);
  if (activeAdLink) {
    let parsed;
    try { parsed = new URL(activeAdLink); } catch { throw new CreatorError("Active ad link must be a valid URL"); }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new CreatorError("Active ad link must use HTTP or HTTPS");
    }
  }
  return {
    active_ad_link: activeAdLink,
    active_domain: text(input.active_domain, "Domain", 160),
    active_language: text(input.active_language, "Language", 120),
    active_time: text(input.active_time, "Active time", 120)
  };
}

async function acceptedDetailsAvailable() {
  // Accepted-deal metadata is retained only in immutable historical snapshots.
  // Do not query the legacy source table or advertise its retired write path.
  return false;
}

module.exports = { prepareAdRightsInvoices, assertLegacyAdRightsInvoiceUploadsAllowedForCreator, getCreatorAdRightsInvoice, deleteCreatorAdRightsInvoice, CreatorError, normalizeInstagramUsername, normalizeProfile, normalizeCreatorAccount, normalizeApproach, normalizeApproachCommunicationFiles, normalizeCreatorWorkflowNegotiation, normalizeCreatorExecution, normalizeCreatorPayment, normalizePaymentAdRights, normalizeAcceptedDetails, createCreatorProfile, updateCreatorProfile, updateCreatorProfileRelationshipStatus, mergeCreatorProfiles, archiveCreatorProfile, listCreatorProfiles, getCreatorProfile, listCreatorAccounts, addCreatorAccount, setCreatorPrimaryAccount, createCreatorWork, createCreatorBrief, assignCreatorToWork, reassignCreatorWork, listCreatorWorks, listCreatorWorkDirectory, listCreatorFounderDecisionQueue, listCreatorApprovalRequests, decideCreatorApprovalRequest, submitCreatorOffer, listCreatorOffers, getCreatorWorkPendingPriceApproval, listCreatorPayables, createCreatorPayable, reconcileCreatorAcceptedDeal, getCreatorAcceptedDealReconciliationFilePath, listCreatorRightsPurchases, createCreatorRightsPurchase, addCreatorRightsPurchaseInvoiceFiles, submitCreatorRightsPurchase, getCreatorRightsPurchaseInvoicePath, deleteCreatorRightsPurchaseInvoice, submitCreatorPayable, discardCreatorPayable, addCreatorPayableInvoiceFiles, getCreatorPayableInvoicePath, deleteCreatorPayableInvoice, decideCreatorPayable, markCreatorPayablePaid, decideCreatorWork, respondToCreatorWorkOffer, getCreatorWork, getCreatorWorkHistory, getCreatorWorkApproach, saveCreatorWorkApproach, getCreatorWorkApproachCommunicationFilePath, getCreatorWorkExecution, saveCreatorWorkExecutionDraft, addCreatorWorkExecutionContractFiles, getCreatorWorkExecutionContractPath, confirmCreatorWorkExecution, getCreatorWorkContent, listCreatorWorkFollowups, createCreatorWorkFollowup, transitionCreatorWorkFollowup, listCreatorProfileFollowups, listCreators, listDispatchProducts, getCreator, findCreatorByInstagramUsername, getCreatorHistory, updateCreatorWorkflowNegotiation, confirmCreatorWorkflowNegotiation, rejectCreatorWorkflowNegotiation, rejectCreatorNegotiation, updateCreatorExecution, updateCreatorPayment, updateCreatorAdRights, requestAdRightsApproval, listAdRightsApprovals, decideAdRightsApproval, getCreatorPaymentDocumentPath, getCreatorExecutionContractPath, getCreatorApproachCommunicationFilePath, deleteCreator, getCreatorMetrics, updateCreatorMetrics, acceptedDetailsAvailable,  };
module.exports.markCreatorWorkUpdatesSeen = markCreatorWorkUpdatesSeen;
module.exports.countCreatorPendingApprovals = countCreatorPendingApprovals;
module.exports.markCreatorPaymentDone = markCreatorPaymentDone;
module.exports.creatorWorkStatus = creatorWorkStatus;
module.exports.creatorWorkIsClosed = creatorWorkIsClosed;
module.exports.getCreatorWorkContent = getCreatorWorkContent;
module.exports.recordCreatorContentUnitEvent = recordCreatorContentUnitEvent;
module.exports.addCreatorContentPublication = addCreatorContentPublication;
module.exports.transitionCreatorWorkHold = transitionCreatorWorkHold;
module.exports.resolveCreatorProfileIdForLegacyInfluencer = resolveCreatorProfileIdForLegacyInfluencer;
module.exports.assertCreatorPayableInvoiceDraft = assertCreatorPayableInvoiceDraft;
module.exports.getCreatorWorkPaymentSummary = getCreatorWorkPaymentSummary;
module.exports.getCreatorWorkAudit = getCreatorWorkAudit;
