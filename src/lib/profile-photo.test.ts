import { MAX_PROFILE_PHOTO_SIZE, pickProfilePhoto } from '@/lib/profile-photo';

const mockLaunchImageLibraryAsync = jest.fn();
const mockResize = jest.fn();
const mockSaveAsync = jest.fn();
const mockRenderAsync = jest.fn();
const mockManipulate = jest.fn();
const mockCopy = jest.fn();
const mockCreate = jest.fn();

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: (...args: unknown[]) => mockLaunchImageLibraryAsync(...args),
}));

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
  ImageManipulator: {
    manipulate: (...args: unknown[]) => mockManipulate(...args),
  },
}));

jest.mock('expo-file-system', () => ({
  Paths: { document: 'file:///documents' },
  Directory: jest.fn().mockImplementation(() => ({ create: (...args: unknown[]) => mockCreate(...args) })),
  File: jest.fn().mockImplementation((...args: unknown[]) => ({
    uri: args.join('/'),
    copy: (...copyArgs: unknown[]) => mockCopy(...copyArgs),
  })),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockSaveAsync.mockResolvedValue({ uri: 'file:///cache/resized.jpg', width: 512, height: 512 });
  mockRenderAsync.mockResolvedValue({ saveAsync: mockSaveAsync });
  mockManipulate.mockReturnValue({
    resize: mockResize,
    renderAsync: mockRenderAsync,
  });
  mockCopy.mockResolvedValue(undefined);
});

describe('pickProfilePhoto', () => {
  it('returns null when the picker is canceled', async () => {
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({ canceled: true, assets: null });

    await expect(pickProfilePhoto()).resolves.toBeNull();
    expect(mockManipulate).not.toHaveBeenCalled();
  });

  it('downsamples and resizes an oversized photo by its longer edge and saves as JPEG', async () => {
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///picked/big.png', width: 3000, height: 2000 }],
    });

    const fileName = await pickProfilePhoto();

    expect(fileName).toMatch(/^avatar-\d+\.jpg$/);
    expect(mockManipulate).toHaveBeenCalledWith('file:///picked/big.png', {
      maxWidth: MAX_PROFILE_PHOTO_SIZE,
      maxHeight: MAX_PROFILE_PHOTO_SIZE,
    });
    expect(mockResize).toHaveBeenCalledWith({ width: MAX_PROFILE_PHOTO_SIZE });
    expect(mockSaveAsync).toHaveBeenCalledWith({ compress: 0.8, format: 'jpeg' });
    expect(mockCopy).toHaveBeenCalledTimes(1);
  });

  it('resizes an oversized portrait photo by height', async () => {
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///picked/tall.jpg', width: 1000, height: 2000 }],
    });

    await pickProfilePhoto();

    expect(mockResize).toHaveBeenCalledWith({ height: MAX_PROFILE_PHOTO_SIZE });
  });

  it('does not upscale a photo that is already within the size limit', async () => {
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///picked/small.png', width: 256, height: 256 }],
    });

    const fileName = await pickProfilePhoto();

    expect(fileName).toMatch(/^avatar-\d+\.jpg$/);
    expect(mockResize).not.toHaveBeenCalled();
    expect(mockSaveAsync).toHaveBeenCalledWith({ compress: 0.8, format: 'jpeg' });
  });
});
