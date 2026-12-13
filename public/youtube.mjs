export const youtubeNotice = '유튜브 링크는 가져오지 않아요. 이 판정기는 글을 원문으로 새로 만든 대본을 검사해요. 유튜브 입력은 원본 영상의 구간을 잘라 쓰는 방식이라 판정 기준이 달라요.';

export function isYoutubeLink(text) {
  if (!/^(?:https?:\/\/)?(?:[a-z0-9-]+\.)*(?:youtube\.com|youtu\.be)\.?(?=[:/?#]|$)/i.test(text) || /\s/u.test(text)) return false;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text);
    return /(^|\.)(youtube\.com|youtu\.be)\.?$/i.test(url.hostname);
  } catch {
    return false;
  }
}
