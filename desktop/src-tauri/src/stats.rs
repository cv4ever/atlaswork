// This computer's status (agents-design D88): free space on each fixed drive, memory, processor cores and time since
// Windows started, which the helper asks for every few minutes and its poll records, so every agent's `computer_status`
// answers without running anything here. Read through Windows' own calls, not a command; nothing in it names a file.
use serde::Serialize;

#[derive(Serialize, Debug)]
pub struct Memory {
    pub total: u64,
    pub free: u64,
}

#[derive(Serialize, Debug)]
pub struct Drive {
    pub name: String,
    pub total: u64,
    pub free: u64,
}

#[derive(Serialize, Debug)]
pub struct Status {
    pub memory: Memory,
    pub drives: Vec<Drive>,
    pub cores: u64,
    pub uptime: u64,
}

/// The status now. A drive that can't be read (a card reader with no card) is left out.
#[cfg(windows)]
pub fn read() -> Status {
    use windows_sys::Win32::Storage::FileSystem::{GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDrives};
    use windows_sys::Win32::System::SystemInformation::{GetTickCount64, GlobalMemoryStatusEx, MEMORYSTATUSEX};
    const DRIVE_FIXED: u32 = 3;
    // SAFETY: each call gets a pointer to a value it fills, or a NUL-terminated path that outlives the call.
    unsafe {
        let mut memory: MEMORYSTATUSEX = std::mem::zeroed();
        memory.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
        let memory = if GlobalMemoryStatusEx(&mut memory) != 0 {
            Memory { total: memory.ullTotalPhys, free: memory.ullAvailPhys }
        } else {
            Memory { total: 0, free: 0 }
        };
        let letters = GetLogicalDrives();
        let drives = (0..26u8)
            .filter(|bit| letters & (1 << bit) != 0)
            .filter_map(|bit| {
                let name = format!("{}:", (b'A' + bit) as char);
                let root: Vec<u16> = format!("{name}\\").encode_utf16().chain(Some(0)).collect();
                if GetDriveTypeW(root.as_ptr()) != DRIVE_FIXED {
                    return None;
                }
                let (mut available, mut total, mut free) = (0u64, 0u64, 0u64);
                (GetDiskFreeSpaceExW(root.as_ptr(), &mut available, &mut total, &mut free) != 0).then_some(Drive { name, total, free })
            })
            .collect();
        Status { memory, drives, cores: cores(), uptime: GetTickCount64() / 1000 }
    }
}

/// Elsewhere (a debug build on another system) only the cores are known.
#[cfg(not(windows))]
pub fn read() -> Status {
    Status { memory: Memory { total: 0, free: 0 }, drives: Vec::new(), cores: cores(), uptime: 0 }
}

fn cores() -> u64 {
    std::thread::available_parallelism().map_or(0, |count| count.get() as u64)
}

#[cfg(all(test, windows))]
mod tests {
    #[test]
    fn reads_memory_drives_cores_and_uptime_that_add_up() {
        let status = super::read();
        assert!(status.memory.total > 0 && status.memory.free <= status.memory.total);
        assert!(status.drives.iter().any(|drive| drive.name == "C:"), "the system drive is fixed");
        assert!(status.drives.iter().all(|drive| drive.total > 0 && drive.free <= drive.total));
        assert!(status.cores > 0 && status.uptime > 0);
    }
}
