"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Image from "next/image";
import { ApiError } from "@/lib/api/client";
import { PHOTO_URL, changePassword, deletePhoto, getProfile, updateProfile, uploadPhoto } from "@/lib/auth/session";
import type { Profile, ProfileUpdate } from "@/types/auth";

const PHOTO_MAX_BYTES = 2 * 1024 * 1024;

const inputClass =
  "w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500";
const primaryButtonClass =
  "rounded-md bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2";
const secondaryButtonClass =
  "rounded-md border border-slate-300 px-4 py-2 hover:bg-slate-100 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500";

type Status = { kind: "success" | "error"; message: string } | null;

function errorMessage(err: unknown, fallback: string) {
  if (err instanceof ApiError) {
    const messages = Object.values(err.fieldErrors).flat();
    if (messages.length) return messages.join(" ");
    if (err.status !== 500) return err.message;
  }
  return fallback;
}

function StatusMessage({ status }: { status: Status }) {
  if (!status) return null;
  return (
    <p
      role={status.kind === "error" ? "alert" : "status"}
      className={
        status.kind === "error"
          ? "rounded-md bg-red-50 p-3 text-sm text-red-800"
          : "rounded-md bg-green-50 p-3 text-sm text-green-800"
      }
    >
      {status.message}
    </p>
  );
}

function validatePhoto(file: File): string | null {
  const name = file.name.toLowerCase();
  if (file.type !== "image/jpeg" || !(name.endsWith(".jpg") || name.endsWith(".jpeg"))) {
    return "Only JPEG (.jpg, .jpeg) files are allowed.";
  }
  if (file.size > PHOTO_MAX_BYTES) return "Photo must be 2 MB or smaller.";
  return null;
}

function PhotoSection({ profile, onChange }: { profile: Profile; onChange: (profile: Profile) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [version, setVersion] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const problem = validatePhoto(file);
    if (problem) {
      setStatus({ kind: "error", message: problem });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      onChange(await uploadPhoto(file));
      setVersion(Date.now());
      setStatus({ kind: "success", message: "Photo updated." });
    } catch (err) {
      setStatus({ kind: "error", message: errorMessage(err, "Photo upload failed. Try again.") });
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    setBusy(true);
    setStatus(null);
    try {
      await deletePhoto();
      onChange({ ...profile, has_photo: false });
      setStatus({ kind: "success", message: "Photo removed." });
    } catch (err) {
      setStatus({ kind: "error", message: errorMessage(err, "Could not remove the photo. Try again.") });
    } finally {
      setBusy(false);
    }
  }

  const initials = (profile.first_name[0] ?? profile.username[0] ?? "?") + (profile.last_name[0] ?? "");

  return (
    <section aria-labelledby="photo-heading" className="space-y-4 rounded-lg border border-slate-200 bg-white p-6">
      <h2 id="photo-heading" className="text-lg font-semibold">
        Profile photo
      </h2>
      <div className="flex items-center gap-6">
        {profile.has_photo ? (
          <Image
            src={`${PHOTO_URL}?v=${version}`}
            alt="Your profile photo"
            width={96}
            height={96}
            unoptimized
            className="h-24 w-24 rounded-full border border-slate-200 object-cover"
          />
        ) : (
          <div
            aria-hidden
            className="flex h-24 w-24 items-center justify-center rounded-full bg-slate-200 text-2xl font-semibold uppercase text-slate-600"
          >
            {initials}
          </div>
        )}
        <div className="space-y-2">
          <div className="flex gap-3">
            <input
              ref={inputRef}
              id="photo"
              type="file"
              accept=".jpg,.jpeg,image/jpeg"
              onChange={handleFile}
              className="sr-only"
              aria-describedby="photo-help"
            />
            <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} className={primaryButtonClass}>
              {busy ? "Working…" : profile.has_photo ? "Change photo" : "Upload photo"}
            </button>
            {profile.has_photo && (
              <button type="button" disabled={busy} onClick={handleRemove} className={secondaryButtonClass}>
                Remove
              </button>
            )}
          </div>
          <p id="photo-help" className="text-xs text-slate-500">
            JPEG only (.jpg, .jpeg), up to 2 MB.
          </p>
        </div>
      </div>
      <StatusMessage status={status} />
    </section>
  );
}

function DetailsSection({
  profile,
  onChange,
}: {
  profile: Profile;
  onChange: (profile: Profile) => void;
}) {
  const [form, setForm] = useState<ProfileUpdate>({
    first_name: profile.first_name,
    last_name: profile.last_name,
    email: profile.email,
    phone: profile.phone,
    address: profile.address,
  });
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  function field(name: keyof ProfileUpdate) {
    return {
      id: name,
      name,
      value: form[name] ?? "",
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setForm((current) => ({ ...current, [name]: event.target.value })),
    };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      onChange(await updateProfile(form));
      setStatus({ kind: "success", message: "Profile details saved." });
    } catch (err) {
      setStatus({ kind: "error", message: errorMessage(err, "Could not save your details. Try again.") });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-labelledby="details-heading"
      className="space-y-4 rounded-lg border border-slate-200 bg-white p-6"
    >
      <h2 id="details-heading" className="text-lg font-semibold">
        Personal details
      </h2>
      <p className="text-sm text-slate-500">
        Username: <span className="font-mono text-slate-700">{profile.username}</span>
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="first_name" className="block text-sm font-medium text-slate-700">
            First name
          </label>
          <input {...field("first_name")} autoComplete="given-name" maxLength={150} className={inputClass} />
        </div>
        <div className="space-y-1">
          <label htmlFor="last_name" className="block text-sm font-medium text-slate-700">
            Last name
          </label>
          <input {...field("last_name")} autoComplete="family-name" maxLength={150} className={inputClass} />
        </div>
        <div className="space-y-1">
          <label htmlFor="email" className="block text-sm font-medium text-slate-700">
            Email
          </label>
          <input {...field("email")} type="email" autoComplete="email" maxLength={254} className={inputClass} />
        </div>
        <div className="space-y-1">
          <label htmlFor="phone" className="block text-sm font-medium text-slate-700">
            Phone
          </label>
          <input
            {...field("phone")}
            type="tel"
            autoComplete="tel"
            maxLength={20}
            placeholder="+1 555 123 4567"
            className={inputClass}
          />
        </div>
      </div>
      <div className="space-y-1">
        <label htmlFor="address" className="block text-sm font-medium text-slate-700">
          Address
        </label>
        <textarea {...field("address")} autoComplete="street-address" rows={3} maxLength={500} className={inputClass} />
      </div>
      <StatusMessage status={status} />
      <button type="submit" disabled={saving} className={primaryButtonClass}>
        {saving ? "Saving…" : "Save details"}
      </button>
    </form>
  );
}

function PasswordSection() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      setStatus({ kind: "error", message: "New passwords do not match." });
      return;
    }
    setSaving(true);
    setStatus(null);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setStatus({ kind: "success", message: "Password changed." });
    } catch (err) {
      setStatus({ kind: "error", message: errorMessage(err, "Could not change your password. Try again.") });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-labelledby="password-heading"
      className="space-y-4 rounded-lg border border-slate-200 bg-white p-6"
    >
      <h2 id="password-heading" className="text-lg font-semibold">
        Change password
      </h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1">
          <label htmlFor="current_password" className="block text-sm font-medium text-slate-700">
            Current password
          </label>
          <input
            id="current_password"
            type="password"
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className={inputClass}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="new_password" className="block text-sm font-medium text-slate-700">
            New password
          </label>
          <input
            id="new_password"
            type="password"
            autoComplete="new-password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className={inputClass}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="confirm_password" className="block text-sm font-medium text-slate-700">
            Confirm new password
          </label>
          <input
            id="confirm_password"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className={inputClass}
          />
        </div>
      </div>
      <p className="text-xs text-slate-500">
        At least 8 characters; not entirely numeric, too common, or too similar to your details.
      </p>
      <StatusMessage status={status} />
      <button type="submit" disabled={saving} className={primaryButtonClass}>
        {saving ? "Changing…" : "Change password"}
      </button>
    </form>
  );
}

export function ProfileSettings({ onProfileChange }: { onProfileChange?: () => void }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getProfile()
      .then(setProfile)
      .catch(() => setError("Unable to load your profile. Try again."));
  }, []);

  function handleChange(next: Profile) {
    setProfile(next);
    onProfileChange?.();
  }

  if (error) {
    return (
      <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-4 text-red-800">
        {error}
      </p>
    );
  }

  if (!profile) {
    return (
      <p aria-busy="true" className="text-slate-500">
        Loading profile…
      </p>
    );
  }

  return (
    <section className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">My Profile</h1>
        <p className="mt-1 text-slate-600">Manage your personal details, photo and password.</p>
      </div>
      <PhotoSection profile={profile} onChange={handleChange} />
      <DetailsSection profile={profile} onChange={handleChange} />
      <PasswordSection />
    </section>
  );
}
