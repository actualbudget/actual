import {
  FileDownloadError,
  FileUploadError,
  isFileDownloadError,
} from './errors';

describe('isFileDownloadError', () => {
  it('accepts errors made by FileDownloadError', () => {
    expect(isFileDownloadError(FileDownloadError('not-zip-file'))).toBe(true);
  });

  it('rejects other thrown values', () => {
    expect(isFileDownloadError(FileUploadError('internal'))).toBe(false);
    expect(isFileDownloadError(new Error('FileDownloadError'))).toBe(false);
    expect(isFileDownloadError(null)).toBe(false);
    expect(isFileDownloadError('FileDownloadError')).toBe(false);
  });
});
