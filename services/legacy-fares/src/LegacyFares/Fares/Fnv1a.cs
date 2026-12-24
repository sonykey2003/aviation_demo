using System.Text;

namespace LegacyFares.Fares;

public static class Fnv1a
{
    private const uint OffsetBasis = 0x811c9dc5;
    private const uint Prime = 0x01000193;

    public static uint Hash32(string value)
    {
        var hash = OffsetBasis;
        var bytes = Encoding.UTF8.GetBytes(value);
        foreach (var b in bytes)
        {
            hash ^= b;
            hash *= Prime;
        }

        return hash;
    }
}

