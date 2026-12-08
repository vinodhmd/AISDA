import { apiFetch } from "@/lib/api/client";
import type { Me, Profile, ProfileUpdate } from "@/types/auth";

export const PHOTO_URL = "/api/v1/me/photo";

export function getMe() {
  return apiFetch<Me>("/api/v1/me");
}

export function login(username: string, password: string) {
  return apiFetch<Me>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export function logout() {
  return apiFetch<void>("/api/v1/auth/logout", { method: "POST" });
}

export function getProfile() {
  return apiFetch<Profile>("/api/v1/me/profile");
}

export function updateProfile(update: ProfileUpdate) {
  return apiFetch<Profile>("/api/v1/me/profile", { method: "PATCH", body: JSON.stringify(update) });
}

export function changePassword(currentPassword: string, newPassword: string) {
  return apiFetch<void>("/api/v1/me/password", {
    method: "POST",
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
  });
}

export function uploadPhoto(photo: File) {
  const body = new FormData();
  body.append("photo", photo);
  return apiFetch<Profile>(PHOTO_URL, { method: "PUT", body });
}

export function deletePhoto() {
  return apiFetch<void>(PHOTO_URL, { method: "DELETE" });
}
