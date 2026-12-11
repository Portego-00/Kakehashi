import { renderHook, waitFor } from "@testing-library/react-native";
import { useRemoteSvg } from "../radicalSvg";

afterEach(() => jest.restoreAllMocks());

it("shares an image request across badges even if the first row unmounts", async () => {
  const request = jest.spyOn(global, "fetch").mockResolvedValue({
    ok: true,
    text: async () => '<svg><path stroke="#000" d="M1 1L4 4" /></svg>',
  } as Response);
  const url = "https://example.com/rib-cage.svg";
  const first = renderHook(() => useRemoteSvg(url, "#ffffff"));
  const second = renderHook(() => useRemoteSvg(url, "#ffffff"));
  first.unmount();
  await waitFor(() => expect(second.result.current).toContain('stroke="#ffffff"'));
  expect(request).toHaveBeenCalledTimes(1);
});
