import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PickControlRepository } from "./pickControlRepository";

const { from, upload } = vi.hoisted(() => ({
  from: vi.fn(),
  upload: vi.fn(),
}));

vi.mock("../../lib/supabase", () => ({
  getSupabaseClient: () => ({ storage: { from } }),
}));

import { chooseHeaderWebp, uploadPickEventHeader } from "./pickEventHeaderUpload";

function repository(setEventHeader = vi.fn().mockResolvedValue(undefined)) {
  return {
    value: { setEventHeader } as unknown as PickControlRepository,
    setEventHeader,
  };
}

function imageFile(type = "image/webp", name = "header.webp") {
  return new File(["header"], name, { type });
}

const measureImage = vi.fn().mockResolvedValue({ width: 1600, height: 800 });

beforeEach(() => {
  from.mockReset();
  upload.mockReset();
  measureImage.mockClear();
  from.mockReturnValue({ upload });
  upload.mockResolvedValue({ data: { path: "ufc-330/event-header" }, error: null });
});

describe("Picks event header upload", () => {
  it("uploads once to the canonical bucket and persists native dimensions through the existing repository", async () => {
    const control = repository();
    const file = imageFile();

    await expect(uploadPickEventHeader({
      eventId: "ufc-330",
      file,
      repository: control.value,
      measureImage,
    })).resolves.toEqual({
      storagePath: "ufc-330/event-header",
      width: 1600,
      height: 800,
    });

    expect(from).toHaveBeenCalledTimes(1);
    expect(from).toHaveBeenCalledWith("pick-event-headers");
    expect(upload).toHaveBeenCalledTimes(1);
    expect(upload).toHaveBeenCalledWith("ufc-330/event-header", file, {
      cacheControl: "0",
      contentType: "image/webp",
      upsert: true,
    });
    expect(control.setEventHeader).toHaveBeenCalledTimes(1);
    expect(control.setEventHeader).toHaveBeenCalledWith("ufc-330", "ufc-330/event-header", 1600, 800);
  });

  it("stores a Football gallery through the same bucket and persists only its primary pointer", async () => {
    const control = repository();
    const files = [imageFile("image/webp", "one.webp"), imageFile("image/png", "two.png"), imageFile("image/jpeg", "three.jpg")];

    await expect(uploadPickEventHeader({
      eventId: "football-week-1",
      file: files[0],
      files,
      repository: control.value,
      measureImage,
    })).resolves.toEqual({
      storagePath: "football-week-1/event-header-gallery-3-1",
      width: 1600,
      height: 800,
    });

    expect(from).toHaveBeenCalledTimes(1);
    expect(upload).toHaveBeenCalledTimes(3);
    expect(upload.mock.calls.map(([path]) => path)).toEqual([
      "football-week-1/event-header-gallery-3-1",
      "football-week-1/event-header-gallery-3-2",
      "football-week-1/event-header-gallery-3-3",
    ]);
    expect(control.setEventHeader).toHaveBeenCalledTimes(1);
    expect(control.setEventHeader).toHaveBeenCalledWith(
      "football-week-1",
      "football-week-1/event-header-gallery-3-1",
      1600,
      800,
    );
  });

  it("rejects galleries larger than four images before storage or metadata writes", async () => {
    const control = repository();
    const files = Array.from({ length: 5 }, (_, index) => imageFile("image/webp", `${index}.webp`));

    await expect(uploadPickEventHeader({
      eventId: "football-week-1",
      file: files[0],
      files,
      repository: control.value,
      measureImage,
    })).rejects.toThrow("Event header supports up to 4 images.");

    expect(from).not.toHaveBeenCalled();
    expect(control.setEventHeader).not.toHaveBeenCalled();
  });

  it("rejects unsupported files before storage or metadata writes", async () => {
    const control = repository();

    await expect(uploadPickEventHeader({
      eventId: "ufc-330",
      file: imageFile("image/gif"),
      repository: control.value,
      measureImage,
    })).rejects.toThrow("Event header must be a JPEG, PNG, WebP, or AVIF image.");

    expect(from).not.toHaveBeenCalled();
    expect(control.setEventHeader).not.toHaveBeenCalled();
  });

  it("rejects files over 20 MB before storage or metadata writes", async () => {
    const control = repository();
    const file = imageFile();
    Object.defineProperty(file, "size", { value: 20 * 1024 * 1024 + 1 });

    await expect(uploadPickEventHeader({
      eventId: "ufc-330",
      file,
      repository: control.value,
      measureImage,
    })).rejects.toThrow("Event header must be 20 MB or smaller.");

    expect(from).not.toHaveBeenCalled();
    expect(control.setEventHeader).not.toHaveBeenCalled();
  });

  it("surfaces storage failures and does not write metadata", async () => {
    const control = repository();
    upload.mockResolvedValue({ data: null, error: { message: "storage denied" } });

    await expect(uploadPickEventHeader({
      eventId: "ufc-330",
      file: imageFile(),
      repository: control.value,
      measureImage,
    })).rejects.toThrow("storage denied");

    expect(upload).toHaveBeenCalledTimes(1);
    expect(control.setEventHeader).not.toHaveBeenCalled();
  });

  it("surfaces metadata failures without a fallback write path", async () => {
    const control = repository(vi.fn().mockRejectedValue(new Error("metadata denied")));

    await expect(uploadPickEventHeader({
      eventId: "ufc-330",
      file: imageFile(),
      repository: control.value,
      measureImage,
    })).rejects.toThrow("metadata denied");

    expect(upload).toHaveBeenCalledTimes(1);
    expect(control.setEventHeader).toHaveBeenCalledTimes(1);
  });

  it("uploads a smaller WebP while retaining the compressed header's real dimensions", async () => {
    const control = repository();
    const file = imageFile("image/png", "large-source.png");
    Object.defineProperty(file, "size", { value: 4_000_000 });
    const blob = new Blob(["compressed"], { type: "image/webp" });
    const optimizeImage = vi.fn().mockResolvedValue({ blob, width: 1200, height: 600 });

    await expect(uploadPickEventHeader({
      eventId: "football-week-2",
      file,
      repository: control.value,
      measureImage,
      optimizeImage,
    })).resolves.toEqual({
      storagePath: "football-week-2/event-header",
      width: 1200,
      height: 600,
    });

    expect(optimizeImage).toHaveBeenCalledWith(file);
    expect(upload).toHaveBeenCalledWith("football-week-2/event-header", blob, {
      cacheControl: "0",
      contentType: "image/webp",
      upsert: true,
    });
    expect(control.setEventHeader).toHaveBeenCalledWith(
      "football-week-2", "football-week-2/event-header", 1200, 600,
    );
  });
});

describe("Event header WebP size target", () => {
  const blob = (size: number, type = "image/webp") => new Blob([new Uint8Array(size)], { type });
  it("keeps the first quality meeting the 300 KB target", async () => {
    const expected = blob(280_000);
    const encode = vi.fn().mockResolvedValueOnce(blob(440_000)).mockResolvedValueOnce(expected);
    expect(await chooseHeaderWebp(3_000_000, encode)).toBe(expected);
    expect(encode.mock.calls).toEqual([[0.82], [0.76]]);
  });
  it("retains the smallest valid result above target without lowering quality below 0.70", async () => {
    const expected = blob(350_000);
    const encode = vi.fn().mockResolvedValueOnce(blob(480_000)).mockResolvedValueOnce(expected).mockResolvedValueOnce(blob(380_000));
    expect(await chooseHeaderWebp(3_000_000, encode)).toBe(expected);
    expect(encode.mock.calls).toEqual([[0.82], [0.76], [0.70]]);
  });
  it("does not replace an original with an invalid, empty or larger file", async () => {
    const encode = vi.fn().mockResolvedValueOnce(blob(100, "image/png")).mockResolvedValueOnce(blob(0)).mockResolvedValueOnce(blob(900_000));
    expect(await chooseHeaderWebp(600_000, encode)).toBeNull();
  });
});
