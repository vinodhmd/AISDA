export type AccessLevel = "admin" | "standard" | "viewer";
export type Portal = "admin" | "workspace" | "view";

export interface Me {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  access_level: AccessLevel;
  portal: Portal;
  permissions: string[];
}

export interface Profile {
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  address: string;
  has_photo: boolean;
}

export type ProfileUpdate = Partial<Omit<Profile, "username" | "has_photo">>;
