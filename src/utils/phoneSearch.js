/** Digits only, without the UK country code or leading zero. */
const toComparableDigits = (value) =>
    String(value || '')
        .replace(/\D/g, '')
        .replace(/^(?:00)?44(?=\d)/, '')
        .replace(/^0+(?=\d)/, '');

/**
 * Whether a saved phone number matches a search, however either is written:
 * "07911", "+44 7911" and "7911" all find "+447911123456" and "07911 123456".
 */
export const phoneMatchesSearch = (phoneNumber, query) => {
    if (!phoneNumber || !/^[+\d\s()-]+$/.test(query)) return false;
    const digits = toComparableDigits(query);
    return digits !== '' && toComparableDigits(phoneNumber).includes(digits);
};
