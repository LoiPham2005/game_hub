import { describe, expect, it } from "vitest";
import { DuplicateFieldError, RoleInUseError, UserNotFoundError } from "./errors";

describe("DomainError.localize", () => {
  it("keeps Vietnamese in .message but returns English with parameters for localize('en')", () => {
    const error = new UserNotFoundError("u-42");

    expect(error.message).toBe('Không tìm thấy người dùng "u-42"');
    expect(error.localize("en")).toEqual({ message: 'User "u-42" not found' });
  });

  it("applies English plural rules and localizes field errors", () => {
    expect(new RoleInUseError("EDITOR", 1).localize("en").message).toBe(
      'Role "EDITOR" is assigned to 1 user — unassign it before deleting',
    );
    expect(new RoleInUseError("EDITOR", 3).localize("en").message).toContain("3 users");

    const duplicate = new DuplicateFieldError("email", "a@b.com");
    expect(duplicate.localize("en")).toEqual({
      message: 'Email "a@b.com" is already in use',
      fields: { email: ["Email is already in use"] },
    });
    expect(duplicate.fields).toEqual({ email: ["Email đã được sử dụng"] });
  });
});
