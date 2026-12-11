export function classify(x: number | undefined, y?: string) {
    if (x === undefined) {
        return "none";
    }
    if (x > 10 && y) {
        return y ?? "big";
    }
    for (let i = 0; i < x; i++) {
        if (i % 2) {
            continue;
        }
    }
    return x > 5 ? "mid" : "small";
}

export const tiny = () => 1;
