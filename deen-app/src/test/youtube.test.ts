import { describe, expect, it } from 'vitest';
import { embedUrl, firstUrl, fmtTime, youtubeInfo } from '../lib/youtube';

describe('youtube links', () => {
  it('parses common forms', () => {
    expect(youtubeInfo('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m5s')).toEqual({ id: 'dQw4w9WgXcQ', list: undefined, start: 65 });
    expect(youtubeInfo('https://youtu.be/dQw4w9WgXcQ?si=abc&t=42')?.start).toBe(42);
    expect(youtubeInfo('https://m.youtube.com/shorts/dQw4w9WgXcQ')?.id).toBe('dQw4w9WgXcQ');
    expect(youtubeInfo('https://youtube.com/live/dQw4w9WgXcQ?feature=share')?.id).toBe('dQw4w9WgXcQ');
    expect(youtubeInfo('https://www.youtube.com/playlist?list=PLabcdefghijk')).toEqual({ id: undefined, list: 'PLabcdefghijk', start: 0 });
  });
  it('rejects others', () => {
    expect(youtubeInfo('https://evil.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(youtubeInfo('https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(youtubeInfo('https://www.youtube.com/watch?v=bad"id')).toBeNull();
    expect(youtubeInfo('javascript:alert(1)')).toBeNull();
  });
  it('builds privacy embed', () => {
    const u = embedUrl({ id: 'dQw4w9WgXcQ', start: 0 }, 90.7, 'https://x.io');
    expect(u.startsWith('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?')).toBe(true);
    expect(u).toContain('start=90'); expect(u).toContain('enablejsapi=1');
    expect(embedUrl({ list: 'PLabcdefghijk', start: 0 }, 0, 'https://x.io')).toContain('/embed/videoseries?');
  });
  it('finds shared url and formats time', () => {
    expect(firstUrl('', 'شاهد هذا https://youtu.be/dQw4w9WgXcQ?si=x')).toBe('https://youtu.be/dQw4w9WgXcQ?si=x');
    expect(fmtTime(3725)).toBe('1:02:05'); expect(fmtTime(65)).toBe('1:05');
  });
});
