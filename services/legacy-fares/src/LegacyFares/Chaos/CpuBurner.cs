namespace LegacyFares.Chaos;

public sealed class CpuBurner : IDisposable
{
    private readonly object _gate = new();
    private CancellationTokenSource? _cts;
    private List<Task> _tasks = new();

    public int ActiveThreads { get; private set; }

    public void Configure(int threads, int dutyPercent)
    {
        threads = Math.Clamp(threads, 1, 4);
        dutyPercent = Math.Clamp(dutyPercent, 10, 100);

        lock (_gate)
        {
            StopInternal();
            _cts = new CancellationTokenSource();
            for (var i = 0; i < threads; i++)
            {
                _tasks.Add(Task.Run(() => BurnLoop(_cts.Token, dutyPercent)));
            }

            ActiveThreads = threads;
        }
    }

    public void Stop()
    {
        lock (_gate)
        {
            StopInternal();
        }
    }

    private void StopInternal()
    {
        if (_cts is not null)
        {
            _cts.Cancel();
            try
            {
                Task.WaitAll(_tasks.ToArray(), TimeSpan.FromSeconds(1));
            }
            catch
            {
                // ignored
            }

            _cts.Dispose();
        }

        _cts = null;
        _tasks = new List<Task>();
        ActiveThreads = 0;
    }

    private static void BurnLoop(CancellationToken cancellationToken, int dutyPercent)
    {
        var spin = TimeSpan.FromMilliseconds(dutyPercent);
        var sleep = TimeSpan.FromMilliseconds(Math.Max(0, 100 - dutyPercent));
        while (!cancellationToken.IsCancellationRequested)
        {
            var start = DateTime.UtcNow;
            while (DateTime.UtcNow - start < spin && !cancellationToken.IsCancellationRequested)
            {
                Thread.SpinWait(50_000);
            }

            if (sleep > TimeSpan.Zero)
            {
                Thread.Sleep(sleep);
            }
        }
    }

    public void Dispose()
    {
        Stop();
    }
}

