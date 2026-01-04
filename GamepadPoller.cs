using System;
using System.Runtime.InteropServices;
using System.Threading;
using System.Text;
using System.Globalization;

namespace GamepadPoller
{
    class Program
    {
        // Structures for XInput
        [StructLayout(LayoutKind.Sequential)]
        public struct XINPUT_STATE
        {
            public uint dwPacketNumber;
            public XINPUT_GAMEPAD Gamepad;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct XINPUT_GAMEPAD
        {
            public ushort wButtons;
            public byte bLeftTrigger;
            public byte bRightTrigger;
            public short sThumbLX;
            public short sThumbLY;
            public short sThumbRX;
            public short sThumbRY;
        }

        // P/Invoke
        // Try XInput9_1_0.dll for broad compatibility (Windows 7/8/10/11)
        [DllImport("xinput9_1_0.dll")]
        public static extern uint XInputGetState(uint dwUserIndex, out XINPUT_STATE pState);

        static void Main(string[] args)
        {
            Console.OutputEncoding = Encoding.UTF8;
            uint controllerIndex = 0;
            if (args.Length > 0) uint.TryParse(args[0], out controllerIndex);

            XINPUT_STATE state = new XINPUT_STATE();
            uint lastPacket = 0;
            bool connected = false;

            while (true)
            {
                uint result = XInputGetState(controllerIndex, out state);

                if (result == 0) // ERROR_SUCCESS
                {
                    if (!connected)
                    {
                        // Just connected
                        connected = true;
                    }

                    // Always send data if connected, or deduplicate by packet number?
                    // Deduplicating by packet number saves CPU/IO
                    if (state.dwPacketNumber != lastPacket)
                    {
                        lastPacket = state.dwPacketNumber;
                        string json = StateToJson(state.Gamepad);
                        Console.WriteLine(json);
                    }
                }
                else
                {
                    if (connected)
                    {
                        connected = false;
                        Console.WriteLine("{\"connected\": false}");
                    }
                    // Poll slower if disconnected
                    Thread.Sleep(500);
                    continue;
                }

                Thread.Sleep(16); // ~60 FPS
            }
        }

        static string StateToJson(XINPUT_GAMEPAD gp)
        {
            // Normalize axes (-32768 to 32767) to -1.0 to 1.0
            // Triggers (0-255) to 0.0 to 1.0
            return string.Format(
                CultureInfo.InvariantCulture,
                "{{\"connected\":true,\"buttons\":{0},\"lt\":{1},\"rt\":{2},\"lx\":{3},\"ly\":{4},\"rx\":{5},\"ry\":{6}}}",
                gp.wButtons,
                Math.Round(gp.bLeftTrigger / 255.0, 3),
                Math.Round(gp.bRightTrigger / 255.0, 3),
                Math.Round(gp.sThumbLX / 32768.0, 3),
                Math.Round(gp.sThumbLY / 32768.0, 3),
                Math.Round(gp.sThumbRX / 32768.0, 3),
                Math.Round(gp.sThumbRY / 32768.0, 3)
            );
        }
    }
}
