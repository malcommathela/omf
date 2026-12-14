import { safeUrl } from '../site/filters.js';
import { validReviewWindow } from '../site/review-window.js';

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PROJECT_ISSUE_PATTERN = /^https:\/\/github\.com\/onemealforward\/omf\/issues\/([1-9]\d*)$/;

export { validUtcDate } from '../site/review-window.js';

function validateLanguageLabels(languages, missionLabel) {
  const message = missionLabel + ': languages must be nonempty, distinct strings';
  if (!Array.isArray(languages) || languages.length === 0) throw new Error(message);
  const positions = new Map();
  for (const [index, language] of languages.entries()) {
    const position = index + 1;
    if (typeof language !== 'string') {
      throw new Error(message + '; entry #' + position + ' must be a string');
    }
    // Normalize only for comparison; preserve the submitted spelling for display.
    const key = language.trim().replace(/\s+/gu, ' ').normalize('NFC').toLowerCase().normalize('NFC');
    if (!key) throw new Error(message + '; entry #' + position + ' is blank');
    const first = positions.get(key);
    if (first !== undefined) {
      throw new Error(message + '; entries #' + first + ' and #' + position + ' are duplicates');
    }
    positions.set(key, position);
  }
}

/** Validate facts that can be checked mechanically, before the public site builds.
 *  Human verification of consent and evidence is still required.
 */
export function validateMissionData(missions, now = new Date()) {
  if (!Array.isArray(missions)) throw new Error('Mission data must be an array');
  const ids = new Set();
  const projectIssues = new Set();
  for (const [index, m] of missions.entries()) {
    const label = 'Mission #' + (index + 1);
    if (!m || typeof m !== 'object' || Array.isArray(m)) throw new Error(label + ': record must be an object');
    for (const key of ['id', 'title', 'description', 'organization', 'location', 'skill', 'mode', 'effort']) {
      if (typeof m[key] !== 'string' || !m[key].trim()) throw new Error(label + ': missing or blank ' + key);
    }
    if (!ID_PATTERN.test(m.id)) throw new Error(label + ': id must be a lowercase slug');
    if (ids.has(m.id)) throw new Error(label + ': duplicate mission id ' + m.id);
    ids.add(m.id);
    if (m.example !== false) throw new Error(label + ': examples may not be published');
    if (!['project', 'organization'].includes(m.kind)) throw new Error(label + ': invalid kind');
    if (!['verified', 'pending', 'expired'].includes(m.status)) throw new Error(label + ': invalid status');
    validateLanguageLabels(m.languages, label);
    if (!validReviewWindow(m.verifiedAt, m.expiresAt, now)) {
      throw new Error(label + ': verification window needs real UTC dates, must not start in the future, and must expire within 90 days');
    }
    if (!safeUrl(m.url) || !safeUrl(m.evidence)) {
      throw new Error(label + ': public action and evidence URLs must be HTTPS');
    }
    if (m.kind === 'project') {
      if (m.organization !== 'OneMealForward') throw new Error(label + ': project organization must be OneMealForward');
      const match = PROJECT_ISSUE_PATTERN.exec(m.url);
      if (!match || m.id !== 'project-' + match[1] || m.evidence !== m.url) {
        throw new Error(label + ': project entry must link to its own canonical issue');
      }
      if (projectIssues.has(match[1])) throw new Error(label + ': duplicate project issue link');
      projectIssues.add(match[1]);
    } else if (m.status === 'verified') {
      if (typeof m.reviewer !== 'string' || !m.reviewer.trim() || !safeUrl(m.consentEvidence)) {
        throw new Error(label + ': verified partner mission needs a reviewer and public consent evidence');
      }
    }
  }
  return true;
}
