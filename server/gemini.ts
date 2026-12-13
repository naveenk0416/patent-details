import { GoogleGenAI, Type, type Schema } from '@google/genai';
import type {
  DrugResult,
  DrugSearchResponse,
  PatentDetail,
  PatentSummary,
  QueryType,
} from '../src/types/patent.ts';

const GEMINI_MODEL = 'gemini-4-neon';

const SYSTEM_INSTRUCTION = `You are a pharmaceutical patent research expert covering the US (USPTO and FDA Orange Book), Europe (EPO), WIPO/PCT and India (Indian Patent Office).
Answer only from knowledge you are confident about.
- Never invent patent numbers, dates, claims, assignees or chemistry. If you are not sure of a value, return null and add the field name to 'notFound'.
- For every patent, give a confidence of 'high', 'medium' or 'low' AND an honest numeric accuracyScore between 0 and 95 (never claim 100% because training-data summaries require verification against live official patent office records).
- For procedures, provide high-level patent-literature summaries of the process-of-preparation claims and worked examples as disclosed in the published patent. Do not add details that are not in the patent; say 'not known' instead.
- Dates must be ISO yyyy-mm-dd. Use null for unknown dates; never guess a day or month.
- Mention your knowledge cutoff in 'dataAsOf' (e.g. '2025-01').`;

function createClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function clampAccuracyScore(
  value: unknown,
  fallbackConfidence?: string
): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.min(95, Math.round(value)));
  }
  if (fallbackConfidence === 'high') return 85;
  if (fallbackConfidence === 'medium') return 65;
  return 40;
}

const patentSummarySchema: Schema = {
  type: Type.OBJECT,
  properties: {
    number: {
      type: Type.STRING,
      description: 'Official patent or publication number including country prefix (e.g., US 7,326,708, EP 1412357, WO 2003/004498, IN 209816).',
    },
    country: {
      type: Type.STRING,
      description: 'Two-letter jurisdiction code: US, EP, WO, or IN.',
    },
    type: {
      type: Type.STRING,
      enum: [
        'compound',
        'salt-or-polymorph',
        'composition',
        'process',
        'method-of-use',
        'other',
      ],
      description: 'Primary patent category.',
    },
    title: {
      type: Type.STRING,
      nullable: true,
      description: 'Official patent title, or null if uncertain.',
    },
    filingDate: {
      type: Type.STRING,
      nullable: true,
      description: 'Filing date in ISO yyyy-mm-dd format, or null if unknown.',
    },
    priorityDate: {
      type: Type.STRING,
      nullable: true,
      description: 'Earliest priority date in ISO yyyy-mm-dd format, or null if unknown.',
    },
    grantDate: {
      type: Type.STRING,
      nullable: true,
      description: 'Grant/issue date in ISO yyyy-mm-dd format, or null if pending or unknown.',
    },
    expiryDate: {
      type: Type.STRING,
      nullable: true,
      description: 'Known expiry date (including known PTE/PTA/SPC/PED extensions if certain) in ISO yyyy-mm-dd format, or null if uncertain.',
    },
    status: {
      type: Type.STRING,
      enum: ['in-force', 'expired', 'pending', 'revoked', 'unknown'],
      description: 'Patent legal status.',
    },
    confidence: {
      type: Type.STRING,
      enum: ['high', 'medium', 'low'],
      description: 'Confidence level in the accuracy of this patent record.',
    },
    accuracyScore: {
      type: Type.INTEGER,
      description: 'Calibrated estimated accuracy percentage from 0 to 95 (never 100, since live legal status requires official registry confirmation).',
    },
  },
  required: [
    'number',
    'country',
    'type',
    'title',
    'filingDate',
    'priorityDate',
    'grantDate',
    'expiryDate',
    'status',
    'confidence',
    'accuracyScore',
  ],
};

const drugProcessOverviewSchema: Schema = {
  type: Type.OBJECT,
  nullable: true,
  description: 'High-level patent-literature overview of disclosed preparation, polymorph/salt, and formulation process patents for this drug.',
  properties: {
    summary: {
      type: Type.STRING,
      nullable: true,
      description: 'High-level 2-3 sentence bibliographic summary of the process-of-preparation and formulation patent landscape disclosed across the drug patent family.',
    },
    overallAccuracyScore: {
      type: Type.INTEGER,
      description: 'Calibrated estimated accuracy percentage (0-95) for the summarized patent process disclosures.',
    },
    accuracyRationale: {
      type: Type.STRING,
      description: 'Plain-language explanation of what is reliably disclosed in published patent literature versus what requires reviewing the original patent PDF.',
    },
    routes: {
      type: Type.ARRAY,
      description: 'High-level summary entries for disclosed process, polymorph/salt, or formulation patent disclosures.',
      items: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Concise title of the disclosed patent route or formulation patent group (e.g., "Asymmetric Catalytic Hydrogenation Process Patent").',
          },
          kind: {
            type: Type.STRING,
            enum: ['synthesis', 'salt-or-polymorph', 'formulation', 'other'],
          },
          patentNumbers: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Published patent numbers associated with this disclosed route or formulation.',
          },
          summary: {
            type: Type.STRING,
            description: 'High-level patent claim scope summary describing what the patent discloses at a conceptual level.',
          },
          keyStages: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'High-level conceptual stages as named in the patent claims/abstract (never invent unverified conditions; say "not known" if uncertain).',
          },
          accuracyScore: {
            type: Type.INTEGER,
            description: 'Calibrated estimated accuracy percentage (0-95) for this entry.',
          },
          confidence: {
            type: Type.STRING,
            enum: ['high', 'medium', 'low'],
          },
          verificationNote: {
            type: Type.STRING,
            description: 'Specific detail the researcher should verify directly in the official patent specification PDF.',
          },
        },
        required: [
          'title',
          'kind',
          'patentNumbers',
          'summary',
          'keyStages',
          'accuracyScore',
          'confidence',
          'verificationNote',
        ],
      },
    },
    limitations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Explicit gaps, omitted details, or post-cutoff caveats preventing 100% certainty.',
    },
  },
  required: [
    'summary',
    'overallAccuracyScore',
    'accuracyRationale',
    'routes',
    'limitations',
  ],
};

const drugSearchSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    exactMatch: {
      type: Type.BOOLEAN,
      description:
        'True ONLY if the user query accurately matches a real drug (generic/brand name) or an exact real patent number. False if misspelled, partial, ambiguous, or not found.',
    },
    matchedPatentNumber: {
      type: Type.STRING,
      nullable: true,
      description: 'If the user searched by an exact real patent number, return the normalized patent number; otherwise null.',
    },
    didYouMean: {
      type: Type.ARRAY,
      description:
        'Google-style "Did you mean" / "Are you looking for" suggestions. When exactMatch is false, return 1-6 close spelling corrections, related drugs, or closely matching real patent numbers. When exactMatch is true, optionally return 2-4 closely related drugs (e.g. combination products or same-class drugs). Never invent fake drugs or fake patent numbers.',
      items: {
        type: Type.OBJECT,
        properties: {
          query: {
            type: Type.STRING,
            description: 'The exact drug name or patent number to run if the user clicks this suggestion.',
          },
          label: {
            type: Type.STRING,
            description: 'Short display title (e.g. "sitagliptin (Januvia)" or "US 7,326,708").',
          },
          reason: {
            type: Type.STRING,
            description: 'Brief reason why this is suggested (e.g. "Possible spelling match", "Fixed-dose combination with metformin", "Related DPP-4 inhibitor").',
          },
          kind: {
            type: Type.STRING,
            enum: ['spelling', 'related-drug', 'related-patent'],
          },
        },
        required: ['query', 'label', 'reason', 'kind'],
      },
    },
    matches: {
      type: Type.ARRAY,
      description: 'List of matching pharmaceutical drugs (usually 1 primary drug, or multiple if ambiguous/combination products exist).',
      items: {
        type: Type.OBJECT,
        properties: {
          genericName: {
            type: Type.STRING,
            description: 'INN / USAN generic drug name (e.g., sitagliptin, apixaban).',
          },
          brandNames: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Major marketed brand/trade names (e.g., Januvia, Eliquis).',
          },
          company: {
            type: Type.STRING,
            nullable: true,
            description: 'Innovator / NDA holder pharmaceutical company, or null if uncertain.',
          },
          casNumber: {
            type: Type.STRING,
            nullable: true,
            description: 'Official CAS Registry Number for the active pharmaceutical ingredient (e.g., 486460-32-6 for sitagliptin), or null if not confidently known.',
          },
          synopsis: {
            type: Type.STRING,
            nullable: true,
            description: 'Concise 2–3 sentence pharmaceutical synopsis covering therapeutic class, mechanism of action, primary clinical indication(s), and high-level patent protection summary.',
          },
          ndaNumbers: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'US FDA NDA or BLA numbers (e.g., NDA 021995), empty array if unknown.',
          },
          fdaApprovalDate: {
            type: Type.STRING,
            nullable: true,
            description: 'Original US FDA approval date in ISO yyyy-mm-dd format, or null if unknown.',
          },
          accuracyScore: {
            type: Type.INTEGER,
            description: 'Calibrated overall estimated accuracy percentage (0-95) for this drug patent portfolio summary.',
          },
          accuracyRationale: {
            type: Type.STRING,
            description: 'Short plain-language explanation of the accuracy rating and which fields need live registry confirmation.',
          },
          processOverview: drugProcessOverviewSchema,
          patents: {
            type: Type.ARRAY,
            items: patentSummarySchema,
            description: 'Key patents covering the drug across US (USPTO / Orange Book), Europe (EP), WIPO/PCT (WO), and India (IN). Only include real patents you are confident exist.',
          },
          exclusivities: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                code: {
                  type: Type.STRING,
                  description: 'US FDA Orange Book exclusivity code (e.g., NCE, PED, ODE, NP, I-xxx, M-xxx).',
                },
                meaning: {
                  type: Type.STRING,
                  description: 'Plain-language meaning of the exclusivity code.',
                },
                expiry: {
                  type: Type.STRING,
                  nullable: true,
                  description: 'Exclusivity expiration date in ISO yyyy-mm-dd format, or null if unknown.',
                },
              },
              required: ['code', 'meaning', 'expiry'],
            },
          },
          notFound: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'List of field names or jurisdictions where reliable data was not known.',
          },
          dataAsOf: {
            type: Type.STRING,
            description: 'Model knowledge cutoff in yyyy-mm format (e.g., 2025-01).',
          },
        },
        required: [
          'genericName',
          'brandNames',
          'company',
          'casNumber',
          'synopsis',
          'ndaNumbers',
          'fdaApprovalDate',
          'accuracyScore',
          'accuracyRationale',
          'processOverview',
          'patents',
          'exclusivities',
          'notFound',
          'dataAsOf',
        ],
      },
    },
  },
  required: ['exactMatch', 'matchedPatentNumber', 'didYouMean', 'matches'],
};

const patentDetailSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    number: { type: Type.STRING },
    country: { type: Type.STRING },
    type: {
      type: Type.STRING,
      enum: [
        'compound',
        'salt-or-polymorph',
        'composition',
        'process',
        'method-of-use',
        'other',
      ],
    },
    title: { type: Type.STRING, nullable: true },
    filingDate: { type: Type.STRING, nullable: true },
    priorityDate: { type: Type.STRING, nullable: true },
    publicationDate: { type: Type.STRING, nullable: true },
    grantDate: { type: Type.STRING, nullable: true },
    expiryDate: { type: Type.STRING, nullable: true },
    status: {
      type: Type.STRING,
      enum: ['in-force', 'expired', 'pending', 'revoked', 'unknown'],
    },
    confidence: {
      type: Type.STRING,
      enum: ['high', 'medium', 'low'],
    },
    accuracyScore: {
      type: Type.INTEGER,
      description: 'Calibrated estimated accuracy percentage (0-95) for this patent detail record.',
    },
    accuracyRationale: {
      type: Type.STRING,
      description: 'Brief explanation of the reliability of this summary and which claims, dates, or procedures require primary-source verification.',
    },
    applicationNumber: { type: Type.STRING, nullable: true },
    familyId: { type: Type.STRING, nullable: true },
    casNumber: {
      type: Type.STRING,
      nullable: true,
      description: 'CAS Registry Number of the primary active compound covered by this patent, or null if uncertain.',
    },
    priorityNumbers: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    cpc: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Cooperative Patent Classification codes (e.g., C07D 487/04).',
    },
    assignees: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    inventors: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    ndaNumbers: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'US FDA NDA numbers that list this patent in the Orange Book, if applicable.',
    },
    abstract: { type: Type.STRING, nullable: true },
    claims: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          number: { type: Type.INTEGER },
          text: { type: Type.STRING },
          category: {
            type: Type.STRING,
            enum: [
              'compound',
              'salt-or-polymorph',
              'composition',
              'process',
              'method-of-use',
              'other',
            ],
          },
          dependsOn: { type: Type.INTEGER, nullable: true },
        },
        required: ['number', 'text', 'category', 'dependsOn'],
      },
    },
    processClaims: {
      type: Type.ARRAY,
      items: { type: Type.INTEGER },
      description: 'Claim numbers that cover a process of preparation / manufacturing scope.',
    },
    examples: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          kind: { type: Type.STRING, enum: ['synthesis', 'formulation'] },
          steps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          temperatures: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          durations: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          yields: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          confidence: {
            type: Type.STRING,
            enum: ['high', 'medium', 'low'],
          },
          accuracyScore: {
            type: Type.INTEGER,
            description: 'Calibrated estimated accuracy percentage (0-95) for this disclosed example summary.',
          },
          verificationNote: {
            type: Type.STRING,
            nullable: true,
            description: 'What specific details in this worked example should be confirmed against the published patent PDF.',
          },
        },
        required: [
          'title',
          'kind',
          'steps',
          'temperatures',
          'durations',
          'yields',
          'confidence',
          'accuracyScore',
          'verificationNote',
        ],
      },
    },
    family: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          number: { type: Type.STRING },
          country: { type: Type.STRING },
          publicationDate: { type: Type.STRING, nullable: true },
        },
        required: ['number', 'country', 'publicationDate'],
      },
    },
    extensions: {
      type: Type.STRING,
      nullable: true,
      description: 'Details of Patent Term Extension (PTE / 35 USC 156), Patent Term Adjustment (PTA), Pediatric Exclusivity (PED), or Supplementary Protection Certificate (SPC), or null if none/unknown.',
    },
    notFound: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    dataAsOf: { type: Type.STRING },
  },
  required: [
    'number',
    'country',
    'type',
    'title',
    'filingDate',
    'priorityDate',
    'publicationDate',
    'grantDate',
    'expiryDate',
    'status',
    'confidence',
    'accuracyScore',
    'accuracyRationale',
    'applicationNumber',
    'familyId',
    'casNumber',
    'priorityNumbers',
    'cpc',
    'assignees',
    'inventors',
    'ndaNumbers',
    'abstract',
    'claims',
    'processClaims',
    'examples',
    'family',
    'extensions',
    'notFound',
    'dataAsOf',
  ],
};

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      const message = err instanceof Error ? err.message : String(err);
      const isRetryable =
        status === 429 ||
        status === 500 ||
        status === 503 ||
        message.includes('UNAVAILABLE') ||
        message.includes('DEADLINE_EXCEEDED');

      if (!isRetryable || attempt === maxAttempts) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

export function mapGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;

  if (status === 403 || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message:
        'Gemini API key was rejected or lacks permission. Please verify your billing-enabled API key in Settings > Secrets.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'Gemini API quota exceeded. If using a free-tier key, please select a billing-enabled API key in Settings > Secrets and try again.',
    };
  }
  if (status === 404 || rawMessage.includes('NOT_FOUND')) {
    return {
      status: 404,
      message: `Requested Gemini model (${GEMINI_MODEL}) was not found or is unavailable for this API key.`,
    };
  }
  if (rawMessage.includes('GEMINI_API_KEY is not configured')) {
    return { status: 500, message: rawMessage };
  }
  return {
    status: status && status >= 400 && status < 600 ? status : 502,
    message: `Patent research request failed: ${rawMessage}`,
  };
}

function sanitizeDrugResult(drug: DrugResult): DrugResult {
  const patents = (drug.patents ?? []).map((p) => ({
    ...p,
    accuracyScore: clampAccuracyScore(p.accuracyScore, p.confidence),
  }));

  const processOverview = drug.processOverview
    ? {
        ...drug.processOverview,
        overallAccuracyScore: clampAccuracyScore(
          drug.processOverview.overallAccuracyScore,
          'medium'
        ),
        routes: (drug.processOverview.routes ?? []).map((r) => ({
          ...r,
          accuracyScore: clampAccuracyScore(r.accuracyScore, r.confidence),
        })),
        limitations: Array.isArray(drug.processOverview.limitations)
          ? drug.processOverview.limitations
          : [],
      }
    : null;

  return {
    ...drug,
    accuracyScore: clampAccuracyScore(drug.accuracyScore, 'high'),
    accuracyRationale:
      drug.accuracyRationale ||
      'Estimated from published patent knowledge; live legal status, term extensions, and exact claim language must be verified against official patent offices.',
    processOverview,
    patents,
  };
}

export async function researchDrugWithGemini(
  query: string,
  detectedType: QueryType
): Promise<DrugSearchResponse> {
  const ai = createClient();

  const isPatentQuery = detectedType !== 'drug';
  const prompt = isPatentQuery
    ? `Perform a STRICT, ACCURATE search for patent number "${query}".
Rules:
- First verify whether "${query}" is an exact, real pharmaceutical patent number you are confident about.
- If "${query}" IS an exact real pharmaceutical patent you are confident about:
  1. Set "exactMatch": true and "matchedPatentNumber" to the normalized patent number.
  2. Return the associated drug(s) in "matches" with genericName, brandNames, company, casNumber (or null if uncertain), synopsis, US FDA ndaNumbers, fdaApprovalDate, accuracyScore (0-95 integer, never 100), accuracyRationale, processOverview (high-level bibliographic summary of disclosed process-of-preparation, polymorph/salt, and formulation patents with honest accuracyScore 0-95 and limitations), US FDA Orange Book exclusivities, and key patents across US, EP, WO, and IN (each with confidence and accuracyScore 0-95) — making sure "${query}" itself is included in the patents list.
  3. Optionally include 2–3 related drugs or combination products in "didYouMean".
- If "${query}" is NOT a known/verified pharmaceutical patent number (e.g. typo in digits, non-existent number, or uncertain):
  1. Set "exactMatch": false, "matchedPatentNumber": null, and "matches": []. Do NOT guess or fabricate a patent record.
  2. Populate "didYouMean" with up to 5 real, verified close-match patent numbers or related drugs the user may have been looking for.
Only include facts you are confident about. Never invent CAS numbers or patent numbers. Use ISO yyyy-mm-dd dates or null.`
    : `Perform a STRICT, ACCURATE pharmaceutical drug search for "${query}".
Rules:
- First verify whether "${query}" accurately matches a real generic (INN/USAN) or marketed brand drug name (ignoring only case and minor whitespace).
- If "${query}" IS an accurate match to a real drug:
  1. Set "exactMatch": true and "matchedPatentNumber": null.
  2. Return the matching drug record(s) in "matches" (primary single-agent drug first, plus exact fixed-dose combinations only if directly matching the query) containing:
     - genericName, brandNames, company, casNumber (official CAS Registry Number of the active moiety, or null if uncertain), synopsis (concise 2–3 sentence pharmaceutical synopsis), US FDA ndaNumbers, fdaApprovalDate
     - accuracyScore (calibrated integer 0-95; never 100 because training-data summaries require live registry verification) and accuracyRationale
     - processOverview: high-level IP summary of published process-of-preparation, salt/polymorph, and formulation patents for this drug (conceptual route/formulation summaries, associated patentNumbers, overallAccuracyScore 0-95, per-route accuracyScore 0-95, verificationNote, and explicit limitations)
     - patents: key patents across US (USPTO & FDA Orange Book), Europe (EPO / EP), WIPO/PCT (WO), and India (Indian Patent Office / IN), each with confidence and accuracyScore (0-95)
     - exclusivities: US FDA Orange Book exclusivities (code, meaning, expiry)
     - notFound: any requested fields or jurisdictions where exact reliable facts are not known
     - dataAsOf: your knowledge cutoff (yyyy-mm)
  3. Populate "didYouMean" with 2–4 related drugs as helpful "Related searches".
- If "${query}" is misspelled, partial/incomplete, ambiguous, or not a recognized real pharmaceutical drug:
  1. Set "exactMatch": false, "matchedPatentNumber": null, and "matches": []. Do NOT silently substitute a different drug into "matches".
  2. Populate "didYouMean" with 1–6 accurate suggestions (likely spelling corrections first with kind: "spelling", followed by related drugs with kind: "related-drug").
Never fabricate CAS numbers, patent numbers, dates, or NDA numbers. Use ISO yyyy-mm-dd dates or null.`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: drugSearchSchema,
        seed: 42,
      },
    })
  );

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response for drug patent research.');
  }

  const parsed = JSON.parse(rawText) as {
    exactMatch?: boolean;
    matchedPatentNumber?: string | null;
    didYouMean?: DrugSearchResponse['didYouMean'];
    matches?: DrugResult[];
  };

  const rawMatches = Array.isArray(parsed.matches) ? parsed.matches : [];
  const exactMatch =
    typeof parsed.exactMatch === 'boolean'
      ? parsed.exactMatch
      : rawMatches.length > 0;

  return {
    query,
    detectedType,
    exactMatch,
    matchedPatentNumber: parsed.matchedPatentNumber ?? null,
    didYouMean: Array.isArray(parsed.didYouMean) ? parsed.didYouMean : [],
    matches: exactMatch ? rawMatches.map(sanitizeDrugResult) : [],
  };
}

export async function researchPatentWithGemini(
  patentNumber: string,
  context?: {
    genericName?: string;
    brandNames?: string[];
    company?: string | null;
    ndaNumbers?: string[];
    summary?: Partial<PatentSummary>;
  }
): Promise<PatentDetail> {
  const ai = createClient();

  const contextLines: string[] = [];
  if (context?.genericName) contextLines.push(`Associated drug: ${context.genericName}`);
  if (context?.brandNames?.length) {
    contextLines.push(`Brand names: ${context.brandNames.join(', ')}`);
  }
  if (context?.company) contextLines.push(`Innovator company: ${context.company}`);
  if (context?.ndaNumbers?.length) {
    contextLines.push(`Known US FDA NDA numbers: ${context.ndaNumbers.join(', ')}`);
  }
  if (context?.summary?.country) {
    contextLines.push(`Jurisdiction: ${context.summary.country}`);
  }
  if (context?.summary?.title) {
    contextLines.push(`Summary title: ${context.summary.title}`);
  }

  const prompt = `Provide a detailed pharmaceutical patent IP analysis for patent number "${patentNumber}".
${contextLines.length ? `Context:\n${contextLines.join('\n')}\n` : ''}
Return a strict JSON object matching the schema with:
- Core bibliographic metadata: number, country, type, title, applicationNumber, familyId, casNumber (CAS Registry Number of the primary active compound covered, or null if uncertain), priorityNumbers, cpc, assignees, inventors, ndaNumbers (US FDA NDA numbers listing this patent if applicable), abstract.
- Calibrated reliability: confidence ('high' | 'medium' | 'low'), accuracyScore (honest integer 0-95; never 100 because training-data summaries require verification against the published patent specification), and accuracyRationale explaining which elements are well-established vs requiring PDF/registry confirmation.
- Dates (ISO yyyy-mm-dd or null — never guess day/month): priorityDate, filingDate, publicationDate, grantDate, expiryDate, and extensions (describe any PTE/35 USC 156, PTA, pediatric exclusivity, or SPC if known, else null).
- Claims: summarise the key independent and important dependent claims with claim number, text summary, category, and dependsOn (parent claim number or null). List process-of-preparation claim numbers in processClaims.
- Procedure of creation (examples): provide high-level patent-literature summaries of worked synthesis or formulation examples disclosed in this patent (e.g. "Example 1: Preparation of ..."). Include conceptual steps, disclosed temperatures, durations, yields, confidence, honest accuracyScore (0-95), and a verificationNote indicating what should be checked against the official patent PDF. Do NOT invent steps or parameters not in the patent; state "not known" or leave arrays empty if not confidently known.
- Family: equivalent family members in other jurisdictions with number, country, and publicationDate (ISO yyyy-mm-dd or null).
- notFound: list any fields that could not be verified with confidence.
- dataAsOf: your knowledge cutoff (yyyy-mm).`;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: patentDetailSchema,
        seed: 42,
      },
    })
  );

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response for patent detail research.');
  }

  const parsed = JSON.parse(rawText) as PatentDetail;
  return {
    ...parsed,
    accuracyScore: clampAccuracyScore(parsed.accuracyScore, parsed.confidence),
    accuracyRationale:
      parsed.accuracyRationale ||
      'Estimated from published patent literature; verify exact granted claims, legal status, and worked example parameters against the official patent office PDF.',
    examples: (parsed.examples ?? []).map((ex) => ({
      ...ex,
      accuracyScore: clampAccuracyScore(ex.accuracyScore, ex.confidence),
    })),
  };
}
