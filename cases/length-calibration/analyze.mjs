import { readFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  countSyllables,
  syllablesPerSecond,
  referenceSyllables,
  referenceSeconds,
} from '../../length.mjs';

const defaultSample = fileURLToPath(new URL('../v0.1.0/shortus-001.json', import.meta.url));
const paths = process.argv.slice(2);
const samplePaths = paths.length ? paths.map((path) => resolve(path)) : [defaultSample];
const round = (value) => Math.round(value * 1000) / 1000;
const sum = (values) => values.reduce((total, value) => total + value, 0);
const durationEstimate = (syllables, rate) => syllables / rate;
const signedOffset = (seconds) => `${seconds < 0 ? '-' : '+'} ${round(Math.abs(seconds))}초`;

async function loadSample(path) {
  const data = JSON.parse(await readFile(path, 'utf8'));
  if (data.template_only || !data.case_id || !Array.isArray(data.sections) || !data.sections.length) {
    throw new Error(`${path}: 실제 대본과 장면 시간이 있는 표본만 분석할 수 있습니다.`);
  }
  const scenes = data.sections.map((section, index) => {
    if (typeof section.text !== 'string' || !section.text.trim()
      || typeof section.duration_seconds !== 'number' || section.duration_seconds <= 0) {
      throw new Error(`${path}: ${index + 1}장면의 대사 또는 표시 시간이 잘못되었습니다.`);
    }
    const syllables = countSyllables(section.text);
    if (syllables <= 0) throw new Error(`${path}: ${index + 1}장면의 음절 수가 0입니다.`);
    return {
      scene: index + 1,
      role: section.role ?? null,
      text: section.text,
      syllables,
      displayedSeconds: section.duration_seconds,
      rate: syllables / section.duration_seconds,
    };
  });
  return {
    caseId: data.case_id,
    path,
    scenes,
    syllables: sum(scenes.map((scene) => scene.syllables)),
    displayedSeconds: sum(scenes.map((scene) => scene.displayedSeconds)),
  };
}

const samples = await Promise.all(samplePaths.map(loadSample));
const referenceSample = samples.find((sample) => sample.caseId === 'shortus-001');
if (referenceSample && (referenceSample.syllables !== referenceSyllables
  || Math.abs(referenceSample.displayedSeconds - referenceSeconds) > 1e-9)) {
  throw new Error('shortus-001의 대사·표시 시간과 판정기의 기준 상수가 다릅니다.');
}
if (new Set(samples.map((sample) => sample.caseId)).size !== samples.length) {
  throw new Error('case_id가 중복되었습니다. 같은 대본을 독립 표본으로 세지 않습니다.');
}

const pooledSyllables = sum(samples.map((sample) => sample.syllables));
const pooledSeconds = sum(samples.map((sample) => sample.displayedSeconds));
const pooledRate = pooledSyllables / pooledSeconds;
const results = samples.map((sample) => {
  const rates = sample.scenes.map((scene) => scene.rate);
  const mean = sum(rates) / rates.length;
  const populationStdDev = Math.sqrt(sum(rates.map((rate) => (rate - mean) ** 2)) / rates.length);
  const minimum = Math.min(...rates);
  const maximum = Math.max(...rates);
  const referenceEstimate = durationEstimate(sample.syllables, syllablesPerSecond);
  const selfCalibrationEstimate = durationEstimate(sample.syllables, pooledRate);
  const leaveOneOutRate = samples.length >= 2
    ? (pooledSyllables - sample.syllables) / (pooledSeconds - sample.displayedSeconds)
    : null;
  const leaveOneOutEstimate = leaveOneOutRate === null
    ? null : durationEstimate(sample.syllables, leaveOneOutRate);
  const fastest = durationEstimate(sample.syllables, maximum);
  const slowest = durationEstimate(sample.syllables, minimum);
  const lowerOffset = referenceEstimate - fastest;
  const upperOffset = slowest - referenceEstimate;
  return {
    caseId: sample.caseId,
    inputPath: relative(process.cwd(), sample.path),
    scenes: sample.scenes.map((scene) => ({
      scene: scene.scene,
      role: scene.role,
      text: scene.text,
      syllables: scene.syllables,
      displayedSeconds: scene.displayedSeconds,
      syllablesPerSecond: round(scene.rate),
    })),
    totalSyllables: sample.syllables,
    displayedSeconds: round(sample.displayedSeconds),
    observedOverallSyllablesPerSecond: round(sample.syllables / sample.displayedSeconds),
    sceneRate: {
      minimum: round(minimum),
      maximum: round(maximum),
      mean: round(mean),
      populationStdDev: round(populationStdDev),
    },
    referenceEstimate: {
      seconds: round(referenceEstimate),
      differenceFromDisplayedSeconds: round(referenceEstimate - sample.displayedSeconds),
      differencePercentOfDisplayed: round((referenceEstimate / sample.displayedSeconds - 1) * 100),
    },
    pooledSelfCalibration: {
      seconds: round(selfCalibrationEstimate),
      differenceFromDisplayedSeconds: round(selfCalibrationEstimate - sample.displayedSeconds),
      differencePercentOfDisplayed: round((selfCalibrationEstimate / sample.displayedSeconds - 1) * 100),
      note: samples.length === 1
        ? '같은 대본으로 속도를 맞춘 자기보정 결과입니다. 독립 정확도 검증이 아닙니다.'
        : '전체 표본에 이 대본을 포함해 맞춘 결과입니다. 독립 정확도 검증이 아닙니다.',
    },
    leaveOneOut: leaveOneOutRate === null
      ? { available: false, reason: '실제 표본이 1건이어서 다른 대본만으로 속도를 추정할 수 없습니다.' }
      : {
        available: true,
        rate: round(leaveOneOutRate),
        seconds: round(leaveOneOutEstimate),
        differenceFromDisplayedSeconds: round(leaveOneOutEstimate - sample.displayedSeconds),
        differencePercentOfDisplayed: round((leaveOneOutEstimate / sample.displayedSeconds - 1) * 100),
      },
    sceneSpeedSensitivity: {
      method: '이 대본에서 관찰한 장면별 최저~최고 음절/초를 전체 대본에 적용한 감도 분석. 경험적 신뢰구간이 아닙니다.',
      fastestSeconds: round(fastest),
      slowestSeconds: round(slowest),
      relativeToReferenceEstimate: {
        lowerSeconds: round(lowerOffset),
        upperSeconds: round(upperOffset),
        expression: `기준 추정 ${signedOffset(-lowerOffset)} ~ 기준 추정 ${signedOffset(upperOffset)}`,
      },
      thresholdFlipBands: [30, 45].map((threshold) => ({
        thresholdSeconds: threshold,
        referenceEstimateFromSeconds: round(threshold * minimum / syllablesPerSecond),
        referenceEstimateToSeconds: round(threshold * maximum / syllablesPerSecond),
        interpretation: '기준 추정 시간이 이 범위에 있으면 관찰된 장면 속도 범위에 따라 경계의 양쪽으로 달라질 수 있습니다.',
      })),
      formula: '가능한 시간=[총 음절/최고 장면 속도, 총 음절/최저 장면 속도]. 경계 T를 가로지를 기준 추정 시간 E의 범위=[T×최저 속도/기준 속도, T×최고 속도/기준 속도].',
    },
  };
});

console.log(JSON.stringify({
  sampleCount: samples.length,
  source: '실제 표본은 지정한 입력 파일만 사용하며 template_only 파일은 거부합니다.',
  reference: { syllables: referenceSyllables, seconds: referenceSeconds, syllablesPerSecond: round(syllablesPerSecond) },
  pooledRate: round(pooledRate),
  results,
}, null, 2));
