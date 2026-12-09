import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  Save,
  Trash2,
  Trees,
} from 'lucide-react';
import {
  CAMPUS_LOCATIONS,
  TREE_SPECIES_LIST,
  TREE_STATUSES,
  createTree,
  getRolePermissions,
  getTodayIso,
  getTrees,
} from '../services/api.js';
import { useCampusMaps } from '../context/CampusMapsContext';
import type { AuthUser, TreeStatus, TreeWithDetails } from '../types/models';
import { ErrorStateCard, PageSkeleton } from '../components/StateFeedback';

interface AddTreePageProps {
  user: AuthUser;
  initialLocation?: string | null;
  onSuccess: (createdTree: TreeWithDetails) => void;
  onCancel: () => void;
}

interface FormErrors {
  tag?: string;
  species?: string;
  location?: string;
  planted_on?: string;
  photo?: string;
  general?: string;
}

export function AddTreePage({
  user,
  initialLocation,
  onSuccess,
  onCancel,
}: AddTreePageProps) {
  const { places, hostels, academicBlocks, gardens, dataVersion } =
    useCampusMaps();
  const permissions = getRolePermissions(user.role);

  const [existingTrees, setExistingTrees] = useState<TreeWithDetails[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [tag, setTag] = useState('');
  const [species, setSpecies] = useState(TREE_SPECIES_LIST[0]);
  const [customSpecies, setCustomSpecies] = useState('');
  const [useCustomSpecies, setUseCustomSpecies] = useState(false);

  const [location, setLocation] = useState(
    initialLocation || places[0]?.name || CAMPUS_LOCATIONS[0].name
  );
  const [customLocation, setCustomLocation] = useState('');
  const [useCustomLocation, setUseCustomLocation] = useState(false);

  const [plantedOn, setPlantedOn] = useState(getTodayIso());
  const [status, setStatus] = useState<TreeStatus>('Healthy');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoFileName, setPhotoFileName] = useState<string | null>(null);

  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialLocation) {
      setLocation(initialLocation);
      setUseCustomLocation(false);
    } else if (places.length > 0) {
      setLocation((prev) => {
        const isInLive = places.some((p) => p.name === prev);
        if (isInLive) return prev;
        return places[0].name;
      });
    }
  }, [initialLocation, places]);

  const loadExisting = useCallback(async () => {
    setLoadError(null);
    try {
      const list = await getTrees();
      setExistingTrees(list);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to initialize form.'
      );
    } finally {
      setLoadingInit(false);
    }
  }, []);

  useEffect(() => {
    loadExisting();
  }, [loadExisting, dataVersion]);

  // Suggest next unused T-XXX tag for convenience
  const suggestedNextTag = (() => {
    let maxNum = 14;
    existingTrees.forEach((t) => {
      const match = t.tag.match(/^T-(\d+)$/i);
      if (match) {
        maxNum = Math.max(maxNum, Number(match[1]));
      }
    });
    return `T-${String(maxNum + 1).padStart(3, '0')}`;
  })();

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrors((prev) => ({
        ...prev,
        photo: 'Please choose a valid image file (JPG, PNG, or WebP).',
      }));
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setErrors((prev) => ({
        ...prev,
        photo: 'Photograph must be smaller than 5 MB.',
      }));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoDataUrl(reader.result);
        setPhotoFileName(file.name);
        setErrors((prev) => ({ ...prev, photo: undefined }));
      }
    };
    reader.onerror = () => {
      setErrors((prev) => ({
        ...prev,
        photo: 'Could not read the selected image file.',
      }));
    };
    reader.readAsDataURL(file);
  };

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    const trimmedTag = tag.trim();

    if (!trimmedTag) {
      next.tag = 'Please enter a unique Tree Tag ID (for example, T-015).';
    } else {
      const duplicate = existingTrees.find(
        (t) => t.tag.toLowerCase() === trimmedTag.toLowerCase()
      );
      if (duplicate) {
        next.tag = `Tag ${trimmedTag} already exists. Please use a unique tag.`;
      }
    }

    const finalSpecies = useCustomSpecies
      ? customSpecies.trim()
      : species.trim();
    if (!finalSpecies) {
      next.species = 'Please specify the tree species.';
    }

    const finalLocation = useCustomLocation
      ? customLocation.trim()
      : location.trim();
    if (!finalLocation) {
      next.location = 'Please provide the campus location.';
    }

    if (!plantedOn) {
      next.planted_on = 'Please select the plantation date.';
    } else if (plantedOn > getTodayIso()) {
      next.planted_on = 'Plantation date cannot be in the future.';
    }

    return next;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSubmitting(true);
    setErrors({});
    try {
      const created = await createTree({
        tag: tag.trim(),
        species: useCustomSpecies ? customSpecies.trim() : species.trim(),
        location: useCustomLocation ? customLocation.trim() : location.trim(),
        planted_on: plantedOn,
        status,
        photoDataUrl,
      });
      onSuccess(created);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to save tree record.';
      if (message.includes('already exists')) {
        setErrors({ tag: message });
      } else {
        setErrors({ general: message });
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!permissions.canCreateTree) {
    return (
      <div className="bg-white border border-[#E3DFD3] rounded-xl p-8 text-center max-w-xl mx-auto space-y-3">
        <h1 className="font-display text-xl font-bold text-[#133123]">
          Administrator Privileges Required
        </h1>
        <p className="text-sm text-[#55635B]">
          Registering new trees is restricted to Campus Administrators. Signed
          in as <strong>{user.role}</strong>, you can log care visits, inspect
          trees, and view Digital Tree Passports.
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-[#1B4332] hover:bg-[#133123] rounded-lg cursor-pointer"
        >
          Return to Tree Map &amp; Register
        </button>
      </div>
    );
  }

  if (loadingInit) {
    return <PageSkeleton rows={4} />;
  }

  if (loadError) {
    return (
      <ErrorStateCard
        title="Could not prepare Add Tree form"
        message={loadError}
        onRetry={loadExisting}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#133123] tracking-tight">
          Add New Tree
        </h1>
        <p className="text-sm text-[#55635B] mt-1">
          Register a newly planted campus tree with its unique Tag ID, species,
          zone location, initial health status, and field photograph.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="lg:col-span-8 bg-white border border-[#E3DFD3] rounded-xl p-6 sm:p-8 space-y-6"
        >
          {errors.general && (
            <div
              role="alert"
              className="p-4 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#B91C1C] flex items-start gap-2.5"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errors.general}</span>
            </div>
          )}

          {/* Unique Tree Tag ID */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="tree-tag"
                className="block text-sm font-semibold text-[#18241E]"
              >
                Unique Tree Tag ID <span className="text-[#B91C1C]">*</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setTag(suggestedNextTag);
                  setErrors((prev) => ({ ...prev, tag: undefined }));
                }}
                className="text-xs font-medium text-[#2D6A4F] hover:text-[#133123] cursor-pointer"
              >
                Use suggested ({suggestedNextTag})
              </button>
            </div>
            <input
              id="tree-tag"
              type="text"
              value={tag}
              onChange={(e) => {
                setTag(e.target.value);
                if (errors.tag) {
                  setErrors((prev) => ({ ...prev, tag: undefined }));
                }
              }}
              placeholder="e.g., T-015"
              aria-invalid={Boolean(errors.tag)}
              aria-describedby={errors.tag ? 'tree-tag-error' : 'tree-tag-help'}
              className={`mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono bg-[#FAF8F4] border rounded-lg text-[#18241E] placeholder:text-[#78877E] focus:outline-none focus:ring-2 ${
                errors.tag
                  ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/15'
                  : 'border-[#DCD6C8] focus:border-[#2D6A4F] focus:ring-[#2D6A4F]/15'
              }`}
            />
            {errors.tag ? (
              <p
                id="tree-tag-error"
                role="alert"
                className="mt-1.5 text-xs font-medium text-[#B91C1C] flex items-center gap-1.5"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{errors.tag}</span>
              </p>
            ) : (
              <p id="tree-tag-help" className="mt-1.5 text-xs text-[#64736A]">
                Must match the physical campus tree tag and be unique across the
                register.
              </p>
            )}
          </div>

          {/* Species & Location Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="tree-species"
                  className="block text-sm font-semibold text-[#18241E]"
                >
                  Tree Species <span className="text-[#B91C1C]">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setUseCustomSpecies((v) => !v);
                    setErrors((prev) => ({ ...prev, species: undefined }));
                  }}
                  className="text-xs font-medium text-[#2D6A4F] hover:text-[#133123] cursor-pointer"
                >
                  {useCustomSpecies ? 'Choose from list' : 'Other species'}
                </button>
              </div>
              {useCustomSpecies ? (
                <input
                  id="tree-species"
                  type="text"
                  value={customSpecies}
                  onChange={(e) => {
                    setCustomSpecies(e.target.value);
                    setErrors((prev) => ({ ...prev, species: undefined }));
                  }}
                  placeholder="Enter botanical or common name"
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F] focus:ring-2 focus:ring-[#2D6A4F]/15"
                />
              ) : (
                <select
                  id="tree-species"
                  value={species}
                  onChange={(e) => setSpecies(e.target.value)}
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F] focus:ring-2 focus:ring-[#2D6A4F]/15"
                >
                  {TREE_SPECIES_LIST.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}
                    </option>
                  ))}
                </select>
              )}
              {errors.species && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#B91C1C]">
                  {errors.species}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="tree-location"
                  className="block text-sm font-semibold text-[#18241E]"
                >
                  Campus Location <span className="text-[#B91C1C]">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setUseCustomLocation((v) => !v);
                    setErrors((prev) => ({ ...prev, location: undefined }));
                  }}
                  className="text-xs font-medium text-[#2D6A4F] hover:text-[#133123] cursor-pointer"
                >
                  {useCustomLocation ? 'Choose campus zone' : 'Custom zone'}
                </button>
              </div>
              {useCustomLocation ? (
                <input
                  id="tree-location"
                  type="text"
                  value={customLocation}
                  onChange={(e) => {
                    setCustomLocation(e.target.value);
                    setErrors((prev) => ({ ...prev, location: undefined }));
                  }}
                  placeholder="e.g., East Auditorium Lawn"
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F] focus:ring-2 focus:ring-[#2D6A4F]/15"
                />
              ) : (
                <select
                  id="tree-location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F] focus:ring-2 focus:ring-[#2D6A4F]/15"
                >
                  {places.length > 0 ? (
                    <>
                      {academicBlocks.length > 0 && (
                        <optgroup label="Academic Blocks (Google Maps)">
                          {academicBlocks.map((p) => (
                            <option key={p.placeId} value={p.name}>
                              {p.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {hostels.length > 0 && (
                        <optgroup label="Hostels (Google Maps)">
                          {hostels.map((p) => (
                            <option key={p.placeId} value={p.name}>
                              {p.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {gardens.length > 0 && (
                        <optgroup label="Gardens & Grounds (Google Maps)">
                          {gardens.map((p) => (
                            <option key={p.placeId} value={p.name}>
                              {p.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </>
                  ) : (
                    CAMPUS_LOCATIONS.map((loc) => (
                      <option key={loc.name} value={loc.name}>
                        {loc.name}
                      </option>
                    ))
                  )}
                </select>
              )}
              {errors.location && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#B91C1C]">
                  {errors.location}
                </p>
              )}
            </div>
          </div>

          {/* Plantation Date & Initial Tree Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label
                htmlFor="planted-on"
                className="block text-sm font-semibold text-[#18241E]"
              >
                Plantation Date <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                id="planted-on"
                type="date"
                max={getTodayIso()}
                value={plantedOn}
                onChange={(e) => {
                  setPlantedOn(e.target.value);
                  setErrors((prev) => ({ ...prev, planted_on: undefined }));
                }}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F] focus:ring-2 focus:ring-[#2D6A4F]/15 tabular-nums"
              />
              {errors.planted_on && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#B91C1C]">
                  {errors.planted_on}
                </p>
              )}
            </div>

            <div>
              <span className="block text-sm font-semibold text-[#18241E]">
                Initial Tree Status <span className="text-[#B91C1C]">*</span>
              </span>
              <div
                className="mt-1.5 grid grid-cols-2 gap-2"
                role="radiogroup"
                aria-label="Initial tree status"
              >
                {TREE_STATUSES.map((option) => {
                  const selected = status === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setStatus(option)}
                      className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                        selected
                          ? 'bg-[#1B4332] text-white border-[#1B4332]'
                          : 'bg-[#FAF8F4] text-[#4C5C53] border-[#DCD6C8] hover:border-[#2D6A4F]'
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Upload Tree Photograph */}
          <div>
            <label
              htmlFor="tree-photo-upload"
              className="block text-sm font-semibold text-[#18241E]"
            >
              Upload Tree Photograph
            </label>
            <p className="text-xs text-[#64736A] mt-0.5">
              Optional. If omitted, a real botanical photograph of the selected
              tree species is assigned until a field photo is uploaded.
            </p>

            {photoDataUrl ? (
              <div className="mt-3 flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-xl bg-[#FAF8F4] border border-[#DCD6C8]">
                <img
                  src={photoDataUrl}
                  alt="Uploaded tree preview"
                  className="h-24 w-32 object-cover rounded-lg border border-[#DCD6C8]"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[#18241E] truncate">
                    {photoFileName || 'Tree photograph attached'}
                  </p>
                  <p className="text-xs text-[#1E6B43] mt-1 inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Ready to save to campus photo register
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPhotoDataUrl(null);
                    setPhotoFileName(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FEE2E2] rounded-lg transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            ) : (
              <label
                htmlFor="tree-photo-upload"
                className="mt-2.5 flex flex-col items-center justify-center border border-dashed border-[#C7C0B0] hover:border-[#2D6A4F] bg-[#FAF8F4] hover:bg-[#F2EFE7] rounded-xl p-6 text-center transition-colors cursor-pointer"
              >
                <ImagePlus
                  className="h-7 w-7 text-[#2D6A4F] mb-2"
                  aria-hidden="true"
                />
                <span className="text-sm font-medium text-[#18241E]">
                  Click to choose a tree photograph
                </span>
                <span className="text-xs text-[#64736A] mt-1">
                  JPG, PNG, or WebP up to 5 MB
                </span>
                <input
                  id="tree-photo-upload"
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="sr-only"
                />
              </label>
            )}
            {errors.photo && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-[#B91C1C]">
                {errors.photo}
              </p>
            )}
          </div>

          {/* Form Action Buttons */}
          <div className="pt-4 border-t border-[#EAE6DC] flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 text-sm font-medium text-[#4C5C53] bg-[#F6F4EE] hover:bg-[#EAE6DC] border border-[#DCD6C8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1B4332] hover:bg-[#133123] rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Saving Tree...' : 'Save Tree'}</span>
            </button>
          </div>
        </form>

        {/* Side Reference Guide */}
        <aside className="lg:col-span-4 bg-white border border-[#E3DFD3] rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-[#E9F3EC] text-[#1B4332] flex items-center justify-center shrink-0">
              <Trees className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[#133123]">
                Tagging Guidelines
              </h2>
              <p className="text-xs text-[#55635B]">
                Campus Register Standards
              </p>
            </div>
          </div>

          <ul className="space-y-3 text-sm text-[#4C5C53]">
            <li>
              Every planted sapling receives a permanent sequential tag such as{' '}
              <span className="font-mono font-semibold text-[#133123]">
                {suggestedNextTag}
              </span>
              .
            </li>
            <li>
              Duplicate tags are blocked automatically so care visits and
              photographs always map to a single tree record.
            </li>
            <li>
              Choosing a GLA University, Mathura campus zone automatically plots
              the tree on the interactive Google Map register.
            </li>
          </ul>

          <div className="pt-4 border-t border-[#EAE6DC]">
            <p className="text-xs font-semibold text-[#55635B]">
              Active Tags Currently Registered ({existingTrees.length})
            </p>
            <p className="mt-2 font-mono text-xs text-[#4C5C53] leading-relaxed tabular-nums">
              {existingTrees
                .map((t) => t.tag)
                .sort()
                .join(' · ')}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
