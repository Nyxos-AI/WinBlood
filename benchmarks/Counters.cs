using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

// x64, inside the guest. The full machine includes the shell, search services,
// shared pages, file cache and the same desktop driver on both sides.
sealed class Counters : IDisposable
{
    [StructLayout(LayoutKind.Sequential)]
    struct Info
    {
        public int size;
        public long commit, limit, peak, total, available, cache, kernel, paged, nonpaged, page;
        public uint handles, processes, threads;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct Raw
    {
        public uint status, low, high;
        public long first, second;
        public uint count;
    }

    [DllImport("psapi.dll")] static extern bool GetPerformanceInfo(out Info info, int bytes);
    [DllImport("kernel32.dll")] static extern bool GetSystemTimes(out long idle, out long kernel, out long user);
    [DllImport("pdh.dll")] static extern int PdhOpenQueryW(IntPtr source, IntPtr data, out IntPtr query);
    [DllImport("pdh.dll", CharSet = CharSet.Unicode)]
    static extern int PdhAddEnglishCounterW(IntPtr query, string path, IntPtr data, out IntPtr counter);
    [DllImport("pdh.dll")] static extern int PdhCollectQueryData(IntPtr query);
    [DllImport("pdh.dll")] static extern int PdhGetRawCounterValue(IntPtr counter, IntPtr type, out Raw data);
    [DllImport("pdh.dll")] static extern int PdhCloseQuery(IntPtr query);

    IntPtr query, reads, writes;
    public void Dispose() { if (query != IntPtr.Zero) PdhCloseQuery(query); query = IntPtr.Zero; }

    public Counters()
    {
        const string disk = @"\PhysicalDisk(_Total)\Disk ";
        if (PdhOpenQueryW(IntPtr.Zero, IntPtr.Zero, out query) != 0 ||
            PdhAddEnglishCounterW(query, disk + "Read Bytes/sec", IntPtr.Zero, out reads) != 0 ||
            PdhAddEnglishCounterW(query, disk + "Write Bytes/sec", IntPtr.Zero, out writes) != 0) {
            Dispose();
            throw new InvalidOperationException("Physical disk counters unavailable");
        }
    }

    static long Bytes(IntPtr counter)
    {
        Raw value;
        if (PdhGetRawCounterValue(counter, IntPtr.Zero, out value) != 0 || value.status > 1)
            throw new InvalidOperationException("Disk counter read failed");
        return value.first;
    }

    public object Sample(int seconds, Action work = null)
    {
        var ram = new List<long>();
        var commit = new List<long>();
        long idle, kernel, user, endIdle, endKernel, endUser;
        if (PdhCollectQueryData(query) != 0 || !GetSystemTimes(out idle, out kernel, out user))
            throw new InvalidOperationException("Initial counters");
        long read = Bytes(reads), written = Bytes(writes);
        var watch = Stopwatch.StartNew();
        if (work != null) work();
        for (int i = 0; i <= seconds; i++) {
            if (i > 0) Thread.Sleep(Math.Max(0, i * 1000 - (int)watch.ElapsedMilliseconds));
            Info info;
            if (!GetPerformanceInfo(out info, Marshal.SizeOf(typeof(Info)))) throw new InvalidOperationException("Memory counters");
            ram.Add((info.total - info.available) * info.page);
            commit.Add(info.commit * info.page);
        }
        watch.Stop();
        if (PdhCollectQueryData(query) != 0 || !GetSystemTimes(out endIdle, out endKernel, out endUser))
            throw new InvalidOperationException("Final counters");
        long total = endKernel - kernel + endUser - user;
        return new { us = watch.Elapsed.Ticks / 10, ram, commit, total_ticks = total, busy_ticks = total - (endIdle - idle),
            read_bytes = Bytes(reads) - read, written_bytes = Bytes(writes) - written };
    }
}
